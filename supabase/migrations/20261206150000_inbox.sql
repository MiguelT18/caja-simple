-- Bandeja de avisos (/app/bandeja). La campana pasa a ser una vista rápida: «Quitar» y «Limpiar» solo marcan
-- `dismissed_at` (y leído); el aviso sigue en la Bandeja. Ahí se destaca (`starred_at`), se busca (`search`) y se
-- borra de verdad. Los avisos se guardan 90 días, salvo los destacados y los pendientes (cron notifications-cleanup).
-- El Asistente deja sus avisos: `wa_handoff` (ya existía) y `ai_ideas_ready` (ideas con IA listas).

alter type public.notification_kind add value if not exists 'ai_ideas_ready';

alter table public.notifications
  add column dismissed_at timestamptz,
  add column starred_at timestamptz,
  -- Lo que guarda el aviso (sucursal, persona, producto…) en minúsculas y sin tildes, para buscar con like.
  add column search text generated always as (private.fold(data::text)) stored;

-- La campana lee solo lo que no se quitó.
create index notifications_bell_idx on public.notifications (user_id, created_at desc) where dismissed_at is null;

grant update (read_at, dismissed_at, starred_at) on public.notifications to authenticated;

-- Pendiente: el aviso es donde se responde (invitación, pedido, reapertura, horas extra, stock). Misma regla que la
-- sesión (src/data/session.ts) y que «Limpiar» (clearNotifications).
create function private.notification_pending(n public.notifications) returns boolean
language sql stable security definer set search_path = ''
as $$
  select case
    when n.reopen_request_id is not null then exists (select 1 from public.reopen_requests r where r.id = n.reopen_request_id and r.status = 'pendiente')
    when n.extra_request_id is not null then exists (select 1 from public.extra_shift_requests r where r.id = n.extra_request_id and r.status = 'pendiente')
    when n.join_request_id is not null then exists (select 1 from public.join_requests r where r.id = n.join_request_id and r.status = 'pendiente')
    when n.stock_request_id is not null then exists (select 1 from public.stock_requests r where r.id = n.stock_request_id and r.status = 'pendiente')
    when n.stock_delivery_id is not null then exists (select 1 from public.stock_deliveries d where d.id = n.stock_delivery_id and d.status = 'pendiente')
    when n.employee_id is not null and n.kind = 'invitation' then exists (select 1 from public.employees e where e.id = n.employee_id and e.status = 'invitado')
    else false
  end
$$;
revoke execute on function private.notification_pending(public.notifications) from public, anon, authenticated;

-- Cada día: fuera lo de más de 90 días que no esté destacado ni pendiente.
create function private.cleanup_notifications() returns integer
language plpgsql security definer set search_path = ''
as $$
declare
  v_count integer;
begin
  delete from public.notifications n
  where n.created_at < now() - interval '90 days'
    and n.starred_at is null
    and not private.notification_pending(n);
  get diagnostics v_count = row_count;
  return v_count;
end;
$$;
revoke execute on function private.cleanup_notifications() from public, anon, authenticated;
select cron.schedule('notifications-cleanup', '30 4 * * *', 'select private.cleanup_notifications()');

-- Ideas con IA listas: aviso a quien las pidió (plpgsql: el valor nuevo del enum no se valida al crear la función).
create function private.notify_ai_ideas() returns trigger
language plpgsql security definer set search_path = ''
as $$
begin
  if new.created_by is null then
    return new;
  end if;
  perform private.notify(new.created_by, 'ai_ideas_ready', new.business_id, null, jsonb_build_object(
    'business', (select b.name from public.businesses b where b.id = new.business_id),
    'count', jsonb_array_length(new.ideas)
  ));
  return new;
end;
$$;
revoke execute on function private.notify_ai_ideas() from public, anon, authenticated;
create trigger business_ai_ideas_notify after insert on public.business_ai_ideas
  for each row execute function private.notify_ai_ideas();
