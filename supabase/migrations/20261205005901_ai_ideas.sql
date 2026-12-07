-- Ideas para vender más con IA (Resumen del negocio) y gastos del período en business_stats.

-- business_stats: igual a la versión de 20261127070000_fast_history_policies.sql, más los gastos del período por
-- sucursal ('expenses') y sus categorías principales ('expense_categories'). Sigue siendo security invoker: la RLS
-- de expenses decide qué ve cada quien.
CREATE OR REPLACE FUNCTION public.business_stats(p_business uuid, p_from date, p_to date)
 RETURNS jsonb
 LANGUAGE sql
 STABLE
 SET search_path TO ''
AS $function$
  with s as (
    select s.id, s.branch_id, s.business_date, s.occurred_at
    from public.sales s
    join public.branches b on b.id = s.branch_id
    where b.business_id = p_business and s.voided_at is null and s.business_date between p_from and p_to
  ),
  lines as (
    select i.sale_id, i.product_id, i.qty, i.qty * i.unit_price - i.discount as amount
    from public.sale_items i
    join s on s.id = i.sale_id
  ),
  totals as (
    select s.id, s.branch_id, s.business_date, s.occurred_at, sum(l.amount) as total
    from s
    join lines l on l.sale_id = s.id
    group by s.id, s.branch_id, s.business_date, s.occurred_at
  ),
  pairs as (
    select a.product_id as a, b.product_id as b, count(*) as times
    from lines a
    join lines b on b.sale_id = a.sale_id and a.product_id < b.product_id
    group by 1, 2
    order by times desc
    limit 5
  ),
  stocked as (
    select inv.product_id, sum(inv.stock) as stock
    from public.inventory inv
    where inv.business_id = p_business and inv.stock > 0
    group by inv.product_id
  ),
  -- La última venta de cada producto, en una sola pasada (antes, una subconsulta por producto).
  last_sales as (
    select i.product_id, max(x.business_date) as last_sale
    from public.sale_items i
    join public.sales x on x.id = i.sale_id
    join public.branches b on b.id = x.branch_id
    where b.business_id = p_business and x.voided_at is null
    group by i.product_id
  ),
  -- Gastos del período (sin los anulados): para comparar cada sucursal y para las ideas con IA.
  ex as (
    select e.branch_id, e.category, e.amount
    from public.expenses e
    join public.branches b on b.id = e.branch_id
    where b.business_id = p_business and e.voided_at is null and e.business_date between p_from and p_to
  ),
  quiet as (
    select p.id, p.name, st.stock, p.created_at::date as created, ls.last_sale
    from stocked st
    join public.products p on p.id = st.product_id
    left join last_sales ls on ls.product_id = p.id
  )
  select jsonb_build_object(
    'products', coalesce((
      select jsonb_agg(t order by t.revenue desc, t.qty desc)
      from (
        select p.id, p.name, sum(l.qty)::int as qty, sum(l.amount) as revenue
        from lines l
        join public.products p on p.id = l.product_id
        group by p.id, p.name
        order by revenue desc, qty desc
        limit 10
      ) t), '[]'::jsonb),
    'branches', coalesce((
      select jsonb_agg(t)
      from (select branch_id as id, sum(total) as revenue, count(*)::int as sales from totals group by branch_id) t
    ), '[]'::jsonb),
    'hours', coalesce((
      select jsonb_agg(t order by t.hour)
      from (
        select extract(hour from occurred_at at time zone 'America/La_Paz')::int as hour, sum(total) as revenue
        from totals group by 1
      ) t), '[]'::jsonb),
    'weekdays', coalesce((
      select jsonb_agg(t order by t.dow)
      from (
        select extract(isodow from business_date)::int as dow, sum(total) as revenue, count(distinct business_date)::int as days
        from totals group by 1
      ) t), '[]'::jsonb),
    'pairs', coalesce((
      select jsonb_agg(jsonb_build_object('a', pa.name, 'b', pb.name, 'aId', pa.id, 'bId', pb.id, 'times', pr.times) order by pr.times desc)
      from pairs pr
      join public.products pa on pa.id = pr.a
      join public.products pb on pb.id = pr.b
    ), '[]'::jsonb),
    'expenses', coalesce((
      select jsonb_agg(t)
      from (select branch_id as id, sum(amount) as amount, count(*)::int as count from ex group by branch_id) t
    ), '[]'::jsonb),
    -- Las 5 categorías que más gastan en cada sucursal.
    'expense_categories', coalesce((
      select jsonb_agg(jsonb_build_object('id', t.branch_id, 'category', t.category, 'amount', t.amount) order by t.branch_id, t.amount desc)
      from (
        select branch_id, category, sum(amount) as amount,
          row_number() over (partition by branch_id order by sum(amount) desc) as n
        from ex group by branch_id, category
      ) t
      where t.n <= 5
    ), '[]'::jsonb),
    -- Con stock y sin ventas en 30 días (o nunca, si existe hace más de 30 días): candidatos a promoción.
    'quiet', coalesce((
      select jsonb_agg(t order by t.last_sale nulls first, t.stock desc)
      from (
        select id, name, stock, last_sale
        from quiet
        where coalesce(last_sale, created) < p_to - 30
        order by last_sale nulls first, stock desc
        limit 5
      ) t), '[]'::jsonb)
  )
$function$;

-- Ideas generadas por la IA (Edge Function `ideas`). Las escribe solo save_ai_ideas, con la clave de servicio.
create table public.business_ai_ideas (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references public.businesses (id) on delete cascade,
  period text not null check (length(period) between 1 and 10),
  ideas jsonb not null check (jsonb_typeof(ideas) = 'array'),
  model text not null,
  created_by uuid references public.profiles (id) on delete set null,
  created_at timestamptz not null default now()
);
create index business_ai_ideas_business_idx on public.business_ai_ideas (business_id, created_at desc);
create index business_ai_ideas_created_by_idx on public.business_ai_ideas (created_by);

alter table public.business_ai_ideas enable row level security;
create policy "La dueña ve las ideas de su negocio" on public.business_ai_ideas for select to authenticated
  using ((select private.is_owner(business_id)));
create policy "Exige la verificación en dos pasos" on public.business_ai_ideas as restrictive for all to authenticated
  using ((select private.mfa_ok())) with check ((select private.mfa_ok()));
revoke all on public.business_ai_ideas from anon, authenticated;
grant select on public.business_ai_ideas to authenticated;

-- Generaciones que le quedan hoy (hora de Bolivia) al negocio: 3 por día.
create function private.ai_ideas_left(p_business uuid) returns int
language sql stable security definer set search_path = ''
as $$
  select greatest(0, 3 - count(*)::int)
  from public.business_ai_ideas
  where business_id = p_business and (created_at at time zone 'America/La_Paz')::date = private.today()
$$;
revoke execute on function private.ai_ideas_left(uuid) from public, anon, authenticated;

-- Cuántas generaciones le quedan hoy a la dueña. Corta a quien no es dueña o está en plan Gratis.
create function public.ai_ideas_quota(p_business uuid) returns int
language plpgsql stable security definer set search_path = ''
as $$
begin
  if not private.mfa_ok() then
    raise exception 'Escribe el código de tu app de autenticación para seguir.' using errcode = '42501';
  end if;
  if not private.is_owner(p_business) then
    raise exception 'Solo la dueña pide ideas para su negocio.' using errcode = '42501';
  end if;
  if private.effective_plan(p_business) = 'Gratis' then
    raise exception 'Las ideas con IA son del plan Negocio.' using errcode = '42501';
  end if;
  return private.ai_ideas_left(p_business);
end;
$$;
revoke execute on function public.ai_ideas_quota(uuid) from public, anon;
grant execute on function public.ai_ideas_quota(uuid) to authenticated;

-- Guarda las ideas. Solo la Edge Function (service_role), después de comprobar con ai_ideas_quota en nombre de la dueña.
-- Vuelve a contar el límite con el negocio bloqueado: dos pedidos a la vez no pasan de 3.
create function public.save_ai_ideas(p_business uuid, p_period text, p_ideas jsonb, p_model text, p_by uuid) returns uuid
language plpgsql security definer set search_path = ''
as $$
declare
  v_id uuid;
begin
  perform 1 from public.businesses where id = p_business for update;
  if private.ai_ideas_left(p_business) = 0 then
    raise exception 'Ya pediste 3 ideas hoy. Vuelve mañana.';
  end if;
  insert into public.business_ai_ideas (business_id, period, ideas, model, created_by)
  values (p_business, p_period, p_ideas, p_model, p_by)
  returning id into v_id;
  return v_id;
end;
$$;
revoke execute on function public.save_ai_ideas(uuid, text, jsonb, text, uuid) from public, anon, authenticated;
grant execute on function public.save_ai_ideas(uuid, text, jsonb, text, uuid) to service_role;
