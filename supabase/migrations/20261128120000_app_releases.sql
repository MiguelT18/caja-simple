-- Versiones de la app: cada versión con nota en src/content/novedades/ avisa una vez a quien le toca
-- («Salió la versión x.y.z», campana y push). La llama .github/workflows/announce-release.yml tras el deploy.

alter type public.notification_kind add value if not exists 'app_release';

-- Versiones ya anunciadas: hace idempotente el aviso (re-deploys y reintentos no lo repiten).
create table public.app_releases (
  version text primary key check (version ~ '^\d+\.\d+\.\d+$'),
  announced_at timestamptz not null default now()
);
alter table public.app_releases enable row level security;
-- Sin políticas: la API no la lee ni la escribe; solo private.announce_release.
create policy "Exige la verificación en dos pasos" on public.app_releases as restrictive for all to authenticated
  using ((select private.mfa_ok())) with check ((select private.mfa_ok()));

-- p = { version, notes: [{ para: 'todos' | 'dueña' | 'empleada', summary }] }, en el orden en que se muestran.
-- Devuelve cuántos avisos creó (0 si la versión ya se anunció).
-- shortcut: cada aviso dispara una llamada de pg_net a send-push; pasar a envío por lotes si hay miles de cuentas.
create or replace function private.announce_release(p jsonb)
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_version text := p ->> 'version';
  v_count integer;
begin
  if jsonb_typeof(p -> 'notes') <> 'array' or jsonb_array_length(p -> 'notes') = 0 then
    raise exception 'La versión % no tiene notas', v_version;
  end if;

  insert into public.app_releases (version) values (v_version) on conflict do nothing;
  if not found then
    return 0;
  end if;

  -- Mismos roles que myNews (src/data/news.ts): dueña si tiene un negocio; empleada si tiene una ficha activa.
  with people as (
    select pr.id,
      exists (select 1 from public.businesses b where b.owner_id = pr.id) as owner,
      exists (select 1 from public.employees e where e.person_id = pr.id and e.status = 'activo') as employee
    from public.profiles pr
  ),
  matched as (
    select pe.id, n.value ->> 'summary' as summary, n.ordinality
    from people pe
    cross join jsonb_array_elements(p -> 'notes') with ordinality as n
    where n.value ->> 'para' = 'todos'
       or (n.value ->> 'para' = 'dueña' and pe.owner)
       or (n.value ->> 'para' = 'empleada' and pe.employee)
  )
  insert into public.notifications (user_id, kind, data)
  select id, 'app_release',
    jsonb_build_object('version', v_version, 'summary', (array_agg(summary order by ordinality))[1], 'count', count(*))
  from matched
  group by id;

  get diagnostics v_count = row_count;
  return v_count;
end
$$;
revoke execute on function private.announce_release(jsonb) from public, anon, authenticated;
