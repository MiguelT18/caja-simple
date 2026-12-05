-- Herramientas del agente de ideas (Edge Function `ideas`): consultas chicas que la IA pide cuando las necesita.
-- Todas son security invoker: la RLS de quien llama (la dueña) decide qué ventas ve. Ventas no anuladas, en el
-- período, opcionalmente de una sucursal. Días de la semana en isodow (1 = lunes … 7 = domingo).

-- Qué se vende más cada día de la semana (los 5 primeros por día) o, con p_product, ese producto día por día.
create function public.ai_product_weekdays(p_business uuid, p_from date, p_to date, p_branch uuid default null, p_product uuid default null)
returns jsonb
language sql stable set search_path = ''
as $$
  with s as (
    select s.id, s.business_date
    from public.sales s
    join public.branches b on b.id = s.branch_id
    where b.business_id = p_business and s.voided_at is null and s.business_date between p_from and p_to
      and (p_branch is null or s.branch_id = p_branch)
  ),
  days as (
    select extract(isodow from business_date)::int as dow, count(distinct business_date)::int as days from s group by 1
  ),
  per as (
    select extract(isodow from s.business_date)::int as dow, i.product_id, sum(i.qty)::int as qty,
      sum(i.qty * i.unit_price - i.discount) as revenue
    from public.sale_items i
    join s on s.id = i.sale_id
    where p_product is null or i.product_id = p_product
    group by 1, 2
  ),
  ranked as (
    select per.*, row_number() over (partition by dow order by qty desc, revenue desc) as n from per
  )
  select coalesce(jsonb_agg(jsonb_build_object(
    'dow', d.dow,
    'days', d.days,
    'products', coalesce((
      select jsonb_agg(jsonb_build_object('id', p.id, 'name', p.name, 'qty', r.qty, 'revenue', r.revenue) order by r.n)
      from ranked r join public.products p on p.id = r.product_id
      where r.dow = d.dow and r.n <= 5
    ), '[]'::jsonb)
  ) order by d.dow), '[]'::jsonb)
  from days d
$$;

-- Los 8 pares de productos que más se compran juntos; con p_dow, solo ese día de la semana.
create function public.ai_pairs(p_business uuid, p_from date, p_to date, p_branch uuid default null, p_dow int default null)
returns jsonb
language sql stable set search_path = ''
as $$
  with s as (
    select s.id
    from public.sales s
    join public.branches b on b.id = s.branch_id
    where b.business_id = p_business and s.voided_at is null and s.business_date between p_from and p_to
      and (p_branch is null or s.branch_id = p_branch)
      and (p_dow is null or extract(isodow from s.business_date)::int = p_dow)
  ),
  lines as (
    select distinct i.sale_id, i.product_id from public.sale_items i join s on s.id = i.sale_id
  ),
  pairs as (
    select a.product_id as a, b.product_id as b, count(*)::int as times
    from lines a
    join lines b on b.sale_id = a.sale_id and a.product_id < b.product_id
    group by 1, 2
    order by times desc
    limit 8
  )
  select coalesce(jsonb_agg(jsonb_build_object('aId', pa.id, 'a', pa.name, 'bId', pb.id, 'b', pb.name, 'times', pr.times) order by pr.times desc), '[]'::jsonb)
  from pairs pr
  join public.products pa on pa.id = pr.a
  join public.products pb on pb.id = pr.b
$$;

-- Ventas por hora (hora de Bolivia); con p_dow, solo ese día de la semana.
create function public.ai_hours(p_business uuid, p_from date, p_to date, p_branch uuid default null, p_dow int default null)
returns jsonb
language sql stable set search_path = ''
as $$
  with s as (
    select s.id, s.occurred_at
    from public.sales s
    join public.branches b on b.id = s.branch_id
    where b.business_id = p_business and s.voided_at is null and s.business_date between p_from and p_to
      and (p_branch is null or s.branch_id = p_branch)
      and (p_dow is null or extract(isodow from s.business_date)::int = p_dow)
  ),
  totals as (
    select s.id, s.occurred_at, sum(i.qty * i.unit_price - i.discount) as total
    from s join public.sale_items i on i.sale_id = s.id
    group by s.id, s.occurred_at
  )
  select coalesce(jsonb_agg(t order by t.hour), '[]'::jsonb)
  from (
    select extract(hour from occurred_at at time zone 'America/La_Paz')::int as hour, sum(total) as revenue, count(*)::int as sales
    from totals group by 1
  ) t
$$;

revoke execute on function public.ai_product_weekdays(uuid, date, date, uuid, uuid) from public, anon;
revoke execute on function public.ai_pairs(uuid, date, date, uuid, int) from public, anon;
revoke execute on function public.ai_hours(uuid, date, date, uuid, int) from public, anon;
grant execute on function public.ai_product_weekdays(uuid, date, date, uuid, uuid) to authenticated;
grant execute on function public.ai_pairs(uuid, date, date, uuid, int) to authenticated;
grant execute on function public.ai_hours(uuid, date, date, uuid, int) to authenticated;

-- Qué herramientas usó la IA («Cómo lo pensó la IA»): solo nombres, nunca los datos.
alter table public.business_ai_ideas add column steps jsonb not null default '[]' check (jsonb_typeof(steps) = 'array');

drop function public.save_ai_ideas(uuid, text, jsonb, text, uuid);
create function public.save_ai_ideas(p_business uuid, p_period text, p_ideas jsonb, p_model text, p_by uuid, p_steps jsonb default '[]')
returns uuid
language plpgsql security definer set search_path = ''
as $$
declare
  v_id uuid;
begin
  perform 1 from public.businesses where id = p_business for update;
  if private.ai_ideas_left(p_business) = 0 then
    raise exception 'Ya pediste 3 ideas hoy. Vuelve mañana.';
  end if;
  insert into public.business_ai_ideas (business_id, period, ideas, model, created_by, steps)
  values (p_business, p_period, p_ideas, p_model, p_by, p_steps)
  returning id into v_id;
  return v_id;
end;
$$;
revoke execute on function public.save_ai_ideas(uuid, text, jsonb, text, uuid, jsonb) from public, anon, authenticated;
grant execute on function public.save_ai_ideas(uuid, text, jsonb, text, uuid, jsonb) to service_role;
