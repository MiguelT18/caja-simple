-- Planes nuevos (IDEAS.md, docs/planes-de-suscripcion.md): Libreta (Gratis), Caja (Negocio) y Caja Fuerte (Pro).
-- · Precios: Caja US$ 15 / 150, Caja Fuerte US$ 29 / 290; cada sucursal extra US$ 9 / 90, en los dos planes pagos.
-- · Sucursales deja de venderse: sus negocios pasan a Caja con sus sucursales (se cobran como extras desde el próximo
--   cobro). El valor queda en el enum por el historial de plan_charges.
-- · Equipo: Libreta 0, Caja hasta 3 por negocio, Caja Fuerte sin tope (la dueña no cuenta). Sobre el tope (al bajar
--   de plan) no se borra nada, pero nadie del equipo abre turno hasta que el negocio pague o quite a quien sobra.
-- · Libreta: 1 sucursal, 150 productos, historial de 90 días y control de stock (antes era de los planes pagos).
-- · Ideas con IA, solo en Caja Fuerte. Precio fundador 30 %. Bono del afiliado según el plan que paga el referido.

update public.businesses set plan = 'Negocio' where plan = 'Sucursales';

-- Precio fundador: 30 % el primer año.
update public.billing_settings set founder_discount = 0.30;
alter table public.billing_settings alter column founder_discount set default 0.30;

-- Bono del afiliado por plan; con precio fundador, por referral_founder_factor (Caja 250 → 180, Caja Fuerte 450 → 324).
alter table public.billing_settings
  add column referral_bonus_by_plan jsonb not null default '{"Negocio": 250, "Pro": 450}'
    check (jsonb_typeof(referral_bonus_by_plan) = 'object'),
  add column referral_founder_factor numeric(3, 2) not null default 0.72 check (referral_founder_factor between 0 and 1),
  drop column referral_bonus_bs,
  drop column referral_founder_bonus_bs;
comment on column public.billing_settings.referral_bonus_by_plan is 'Bono único del afiliado (Bs) según el plan del cobro, en el segundo pago del negocio (o el primero si es anual).';
comment on column public.billing_settings.referral_founder_factor is 'Parte del bono que se paga cuando ese pago tiene precio fundador.';

create or replace function private.plan_usd(p_plan public.plan, p_period public.plan_period, p_extra integer)
returns numeric language sql immutable set search_path = '' as $$
  select case p_plan
    when 'Negocio' then case p_period when 'mensual' then 15 + 9 * p_extra else 150 + 90 * p_extra end
    when 'Pro' then case p_period when 'mensual' then 29 + 9 * p_extra else 290 + 90 * p_extra end
  end
$$;

-- Personas del equipo que permite el plan del negocio (null: sin tope). La dueña, si se agrega, no cuenta.
create function private.employee_cap(p_business uuid) returns integer
language sql stable security definer set search_path = ''
as $$
  select case private.effective_plan(p_business) when 'Gratis' then 0 when 'Pro' then null else 3 end
$$;
revoke execute on function private.employee_cap(uuid) from public, anon;
grant execute on function private.employee_cap(uuid) to authenticated;

create function private.team_size(p_business uuid) returns integer
language sql stable security definer set search_path = ''
as $$
  select count(*)::integer from public.employees e join public.businesses b on b.id = e.business_id
  where e.business_id = p_business and e.person_id is distinct from b.owner_id
$$;
revoke execute on function private.team_size(uuid) from public, anon;
grant execute on function private.team_size(uuid) to authenticated;

-- Invitar o sumar a alguien (también por pedido para unirse): dentro del tope del plan.
create function private.check_employee_limit() returns trigger
language plpgsql security definer set search_path = ''
as $$
declare
  v_cap integer;
begin
  if new.person_id is not null and new.person_id = (select b.owner_id from public.businesses b where b.id = new.business_id) then
    return new;
  end if;
  -- Bloquea el negocio: dos invitaciones a la vez no pasan el tope.
  perform 1 from public.businesses b where b.id = new.business_id for update;
  v_cap := private.employee_cap(new.business_id);
  if v_cap is not null and private.team_size(new.business_id) >= v_cap then
    if v_cap = 0 then
      raise exception 'El plan Libreta es para quien atiende solo su negocio. Para sumar a alguien al equipo, pasa al plan Caja.'
        using errcode = 'P0001';
    end if;
    raise exception 'El plan Caja incluye hasta % personas en el equipo. Para sumar más, pasa al plan Caja Fuerte.', v_cap
      using errcode = 'P0001';
  end if;
  return new;
end;
$$;
create trigger employees_check_limit before insert on public.employees
  for each row execute function private.check_employee_limit();

create or replace function private.check_shift_schedule()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $$
declare
  v_shift public.shifts;
  v_emp public.employees;
  v_reason text;
  v_extra uuid;
begin
  select * into v_shift from public.shifts s where s.id = new.shift_id;
  select * into v_emp from public.employees e
  where e.person_id = (select auth.uid())
    and e.branch_id = new.branch_id
    and e.shift_ids @> array[new.shift_id]
    and e.status = 'activo';
  if v_emp.id is null then
    if private.owner_runs_cash(new.branch_id) and v_shift.branch_id = new.branch_id and v_shift.archived_at is null then
      return new;
    end if;
    raise exception 'Solo puedes abrir tu propio turno. El turno % lo abre quien trabaja en él.', lower(v_shift.name)
      using errcode = 'P0001';
  end if;
  -- Sobre el tope del plan (bajó de plan): nadie del equipo abre hasta que el negocio pague o quite a quien sobra.
  if v_emp.person_id is distinct from (select b.owner_id from public.businesses b where b.id = v_emp.business_id)
     and private.team_size(v_emp.business_id) > coalesce(private.employee_cap(v_emp.business_id), 2147483647) then
    if private.employee_cap(v_emp.business_id) = 0 then
      raise exception 'El negocio pasó al plan Libreta, que es para quien atiende solo. Para abrir turnos con el equipo, quien administra el negocio tiene que pasar al plan Caja.'
        using errcode = 'P0001';
    end if;
    raise exception 'El plan del negocio permite % personas en el equipo y hay %. Quien administra el negocio puede mejorar el plan o quitar a quien ya no trabaja ahí.',
      private.employee_cap(v_emp.business_id), private.team_size(v_emp.business_id) using errcode = 'P0001';
  end if;
  v_reason := private.shift_closed_reason(new.shift_id, private.shift_date(new.shift_id));
  if private.in_shift_window(v_shift.start_time, v_shift.end_time, (now() at time zone 'America/La_Paz')::time,
                             v_emp.open_early_min, v_emp.open_late_min)
     and v_reason is null then
    return new;
  end if;

  select r.id into v_extra from public.extra_shift_requests r
  where r.shift_id = new.shift_id and r.requested_by = (select auth.uid())
    and r.status = 'aceptada' and r.used_at is null and r.decided_at > now() - interval '12 hours'
  order by r.decided_at desc limit 1
  for update;
  if v_extra is not null then
    update public.extra_shift_requests set close_id = new.id, used_at = now() where id = v_extra;
    return new;
  end if;

  if v_reason is not null then
    raise exception '%. Ese día, pide abrir el turno % como horas extra.', v_reason, lower(v_shift.name) using errcode = 'P0001';
  end if;
  raise exception 'El turno % se abre de % a %. Fuera de ese horario, pide abrirlo como horas extra.',
    lower(v_shift.name),
    to_char(v_shift.start_time - make_interval(mins => v_emp.open_early_min), 'HH24:MI'),
    to_char(v_shift.end_time + make_interval(mins => v_emp.open_late_min), 'HH24:MI')
    using errcode = 'P0001';
end;
$$;

drop function public.create_plan_charge(uuid, integer, public.plan_period, public.charge_method);
drop function private.create_plan_charge(uuid, integer, public.plan_period, public.charge_method);
create function private.create_plan_charge(p_business uuid, p_branches integer, p_period plan_period, p_method charge_method, p_plan plan)
 RETURNS uuid
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $$
declare
  v_branches integer;
  v_plan public.plan;
  v_extra integer;
  v_rate record;
  v_settings public.billing_settings;
  v_usd numeric;
  v_discount numeric(3, 2) := 0;
  v_reason text;
  v_founder_since date;
  v_referred_by uuid;
  v_left integer;
  v_months smallint;
  v_end date;
  v_id uuid;
begin
  if not private.mfa_ok() then
    raise exception 'Escribe el código de tu app de autenticación para seguir.' using errcode = '42501';
  end if;
  if not private.is_owner(p_business) then
    raise exception 'Solo quien es titular del negocio puede pagar su plan.' using errcode = '42501';
  end if;
  if p_plan is null or p_plan not in ('Negocio', 'Pro') then
    raise exception 'Elige el plan Caja o Caja Fuerte.' using errcode = 'P0001';
  end if;
  if p_branches is null or p_branches < 1 or p_branches > 20 then
    raise exception 'Elige de 1 a 20 locales.' using errcode = 'P0001';
  end if;
  -- Bloquea el negocio: dos pedidos a la vez no crean dos cobros.
  select b.founder_since, b.referred_by into v_founder_since, v_referred_by from public.businesses b where b.id = p_business for update;
  select * into v_settings from public.billing_settings;
  -- Precio fundador: el negocio ya fundador dentro de su año, o uno nuevo mientras queden cupos (más para un referido).
  if v_founder_since is not null then
    v_end := (v_founder_since + make_interval(months => v_settings.founder_months))::date;
    if v_end > private.today() then
      v_discount := v_settings.founder_discount;
      -- Anual: el descuento cubre solo los meses de fundador que le quedan (los empezados cuentan enteros), hasta 12.
      if p_period = 'anual' then
        select least(12, extract(year from x) * 12 + extract(month from x) + case when extract(day from x) > 0 then 1 else 0 end)::smallint
        into v_months from age(v_end, private.today()) x;
      end if;
    end if;
  elsif v_settings.founder_active then
    -- El enlace de un afiliado asegura el precio fundador: el referido tiene cupo hasta referral_founder_slots.
    select case when v_referred_by is null then v_settings.founder_slots else v_settings.referral_founder_slots end - count(*)
    into v_left from public.businesses b where b.founder_since is not null;
    if v_left > 0 then
      v_discount := v_settings.founder_discount;
      -- Fundador nuevo: su período empieza al pagar, así que el año entero va con descuento.
      if p_period = 'anual' then
        v_months := least(12, v_settings.founder_months);
      end if;
    end if;
  end if;
  if v_discount > 0 then
    v_reason := 'fundador';
  end if;
  select greatest(p_branches, count(*)::integer) into v_branches from public.branches br where br.business_id = p_business;
  v_plan := p_plan;
  v_extra := v_branches - 1;

  select c.id into v_id from public.plan_charges c
  where c.business_id = p_business and c.plan = v_plan and c.period = p_period and c.method = p_method
    and c.extra_branches = v_extra and c.discount = v_discount and c.discount_reason is not distinct from v_reason
    and c.discount_months is not distinct from v_months and c.paid_at is null and c.expires_at > now()
  order by c.created_at desc
  limit 1;
  if v_id is not null then
    return v_id;
  end if;

  select * into v_rate from private.current_rate();
  if v_rate.usd_bob is null then
    raise exception 'Todavía no tenemos el tipo de cambio del BCB. Intenta en unos minutos o escríbenos.' using errcode = 'P0001';
  end if;
  -- Mensual: el descuento entero. Anual: solo sobre los meses de fundador (v_months de 12).
  v_usd := round(private.plan_usd(v_plan, p_period, v_extra) * (1 - v_discount * coalesce(v_months, 12) / 12.0), 2);

  insert into public.plan_charges (business_id, plan, period, extra_branches, discount, discount_months, discount_reason, usd, rate, rate_date, tax_rate, amount_bs, method, expires_at)
  values (p_business, v_plan, p_period, v_extra, v_discount, v_months, v_reason, v_usd, v_rate.usd_bob, v_rate.rate_date, v_settings.tax_rate,
          private.bs_total(v_usd, v_rate.usd_bob, v_settings.tax_rate), p_method, now() + make_interval(days => v_settings.charge_days))
  returning id into v_id;
  return v_id;
end;
$$;
revoke execute on function private.create_plan_charge(uuid, integer, public.plan_period, public.charge_method, public.plan) from public, anon;
grant execute on function private.create_plan_charge(uuid, integer, public.plan_period, public.charge_method, public.plan) to authenticated;
create function public.create_plan_charge(p_business uuid, p_branches integer, p_period public.plan_period, p_method public.charge_method, p_plan public.plan default 'Negocio')
returns uuid language sql set search_path = ''
as $$ select private.create_plan_charge(p_business, p_branches, p_period, p_method, p_plan) $$;
revoke execute on function public.create_plan_charge(uuid, integer, public.plan_period, public.charge_method, public.plan) from public, anon;
grant execute on function public.create_plan_charge(uuid, integer, public.plan_period, public.charge_method, public.plan) to authenticated;

create or replace function private.check_branch_limit()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $$
declare
  v_plan public.plan;
begin
  -- Bloquea el negocio: dos inserts a la vez no pasan el límite.
  perform 1 from public.businesses b where b.id = new.business_id for update;
  v_plan := private.effective_plan(new.business_id);
  if v_plan = 'Gratis' and exists (select 1 from public.branches br where br.business_id = new.business_id) then
    raise exception 'El plan Libreta incluye 1 sucursal. Para agregar más, pasa al plan Caja: cada sucursal extra se suma a tu cobro.' using errcode = 'P0001';
  end if;
  return new;
end;
$$;

create or replace function private.history_start(p_branch uuid)
 RETURNS date
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $$
  select case when private.effective_plan(br.business_id) = 'Gratis' then private.today() - 90 else '-infinity'::date end
  from public.branches br
  where br.id = p_branch
$$;

create or replace function public.ai_ideas_quota(p_business uuid)
 RETURNS integer
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $$
begin
  if not private.mfa_ok() then
    raise exception 'Escribe el código de tu app de autenticación para seguir.' using errcode = '42501';
  end if;
  if not private.is_owner(p_business) then
    raise exception 'Solo quien es titular pide ideas para su negocio.' using errcode = '42501';
  end if;
  if private.effective_plan(p_business) <> 'Pro' then
    raise exception 'Las ideas con IA son del plan Caja Fuerte.' using errcode = '42501';
  end if;
  return private.ai_ideas_left(p_business);
end;
$$;

create or replace function private.check_promotion_plan()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $$
begin
  if private.effective_plan(new.business_id) = 'Gratis' then
    raise exception 'Las promociones son de los planes pagos. Para crearlas o cambiarlas, pasa al plan Caja.' using errcode = 'P0001';
  end if;
  -- if aparte: en promotion_products, nombrar new.branch_ids ya falla.
  if tg_table_name = 'promotions' then
    if new.branch_ids is not null and exists (
      select 1 from unnest(new.branch_ids) b(id)
      where not exists (select 1 from public.branches br where br.id = b.id and br.business_id = new.business_id)
    ) then
      raise exception 'Una de las sucursales no es de este negocio.' using errcode = 'P0001';
    end if;
  end if;
  return new;
end;
$$;

create or replace function private.check_product_component()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $$
begin
  if private.effective_plan(new.business_id) = 'Gratis' then
    raise exception 'Los combos son de los planes pagos. Para armar uno, pasa al plan Caja.' using errcode = 'P0001';
  end if;
  if exists (select 1 from public.product_components pc where pc.combo_id = new.component_id) then
    raise exception 'Un combo no puede incluir otro combo' using errcode = 'P0001';
  end if;
  if exists (select 1 from public.product_components pc where pc.component_id = new.combo_id) then
    raise exception 'Este producto ya está dentro de un combo: no puede ser un combo' using errcode = 'P0001';
  end if;
  update public.inventory set stock = null, min_stock = null where product_id = new.combo_id and stock is not null;
  return new;
end;
$$;

create or replace function private.check_product_limit()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $$
begin
  -- Bloquea el negocio: dos inserts a la vez no pasan el límite.
  perform 1 from public.businesses b where b.id = new.business_id for update;
  if private.effective_plan(new.business_id) = 'Gratis'
     and (select count(*) from public.products p where p.business_id = new.business_id) >= 150 then
    raise exception 'El plan Libreta incluye hasta 150 productos. Para agregar más, pasa al plan Caja.' using errcode = 'P0001';
  end if;
  return new;
end;
$$;

create or replace function public.start_trial(p_business uuid)
 RETURNS date
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $$
declare
  v_days smallint := public.trial_offer(p_business);
  v_until date;
begin
  if not private.mfa_ok() then
    raise exception 'Escribe el código de tu app de autenticación para seguir.' using errcode = '42501';
  end if;
  if v_days is null then
    raise exception 'Este negocio no puede activar la prueba: es solo para quien es titular, en Libreta y una vez por persona.' using errcode = 'P0001';
  end if;
  -- Una sola vez por persona: si ya estaba (dos clics seguidos), no inserta.
  insert into private.trials (person_id) values ((select auth.uid())) on conflict do nothing;
  if not found then
    raise exception 'Ya usaste tu prueba gratis del plan Caja.' using errcode = 'P0001';
  end if;
  update public.businesses
  set plan = 'Negocio', plan_until = private.today() + v_days - 1, trial = true
  where id = p_business
  returning plan_until into v_until;
  return v_until;
end;
$$;

drop trigger inventory_freeze_stock on public.inventory;
drop function private.freeze_stock();

create or replace function private.send_stock(p_branch uuid, p_product uuid, p_qty integer, p_reason text)
 RETURNS boolean
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $$
declare
  v_inv public.inventory;
begin
  if not private.needs_receipt(p_branch) then
    perform private.record_stock_move(p_branch, p_product, 'entrada', p_qty, p_reason);
    return false;
  end if;
  select * into v_inv from public.inventory i where i.branch_id = p_branch and i.product_id = p_product;
  if v_inv.product_id is null then
    raise exception 'Ese producto no está en esta sucursal.' using errcode = 'P0001';
  end if;
  if v_inv.stock is null then
    raise exception 'Este producto no lleva control de stock.' using errcode = 'P0001';
  end if;
  perform private.hold_stock(p_branch, p_product, p_qty, p_reason);
  return true;
end;
$$;

create or replace function private.request_stock_entry(p_branch uuid, p_product uuid, p_qty integer, p_reason text)
 RETURNS uuid
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $$
declare
  v_me uuid := (select auth.uid());
  v_inv public.inventory;
  v_request uuid;
begin
  if not private.mfa_ok() then
    raise exception 'Escribe el código de tu app de autenticación para seguir.' using errcode = '42501';
  end if;
  if not private.can_use_branch(p_branch) then
    raise exception 'No tienes acceso a esa sucursal.' using errcode = '42501';
  end if;
  if private.owns_branch(p_branch) then
    raise exception 'Como administras el negocio, registra la entrada directamente.' using errcode = 'P0001';
  end if;
  if p_qty is null or p_qty < 1 or p_qty > 100000 then
    raise exception 'Revisa la cantidad.' using errcode = 'P0001';
  end if;
  select * into v_inv from public.inventory i where i.branch_id = p_branch and i.product_id = p_product;
  if v_inv.product_id is null then
    raise exception 'Ese producto no está en esta sucursal.' using errcode = 'P0001';
  end if;
  if v_inv.stock is null then
    raise exception 'Este producto no lleva control de stock.' using errcode = 'P0001';
  end if;

  insert into public.stock_requests (business_id, branch_id, product_id, qty, reason, requested_by)
  values (v_inv.business_id, p_branch, p_product, p_qty, nullif(btrim(p_reason), ''), v_me)
  returning id into v_request;

  insert into public.notifications (user_id, kind, business_id, stock_request_id, data)
  values ((select b.owner_id from public.businesses b where b.id = v_inv.business_id), 'stock_request', v_inv.business_id, v_request,
    jsonb_build_object(
      'person', private.full_name(v_me),
      'product', (select p.name from public.products p where p.id = p_product),
      'qty', p_qty,
      'branch', (select br.name from public.branches br where br.id = p_branch),
      'reason', nullif(btrim(p_reason), '')
    ));
  return v_request;
end;
$$;

create or replace function private.take_stock(p_branch uuid, p_product uuid, p_qty integer, p_part text)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $$
declare
  v_item public.inventory;
begin
  select * into v_item from public.inventory i
  where i.branch_id = p_branch and i.product_id = p_product
  for update;
  if not found then
    raise exception 'El combo incluye «%», que no se vende en esta sucursal', p_part using errcode = 'P0001';
  end if;
  if v_item.stock is null then
    return;
  end if;
  if v_item.stock < p_qty then
    if p_part is null then
      raise exception 'No hay stock suficiente (quedan %)', v_item.stock using errcode = 'P0001';
    end if;
    raise exception 'No hay stock de «%» para el combo (quedan %)', p_part, v_item.stock using errcode = 'P0001';
  end if;
  update public.inventory set stock = stock - p_qty
  where branch_id = p_branch and product_id = p_product;

  if v_item.stock > v_item.min_stock and v_item.stock - p_qty <= v_item.min_stock then
    perform private.notify(
      (select b.owner_id from public.businesses b where b.id = v_item.business_id),
      'low_stock', v_item.business_id, null, jsonb_build_object(
        'product', (select p.name from public.products p where p.id = p_product),
        'branch', (select br.name from public.branches br where br.id = p_branch),
        'stock', v_item.stock - p_qty,
        'minStock', v_item.min_stock
      ));
  end if;
end;
$$;

create or replace function private.void_sale(p_sale uuid)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $$
declare
  v_me uuid := (select auth.uid());
  v_sale public.sales;
  v_item record;
  v_owner boolean;
begin
  if not private.mfa_ok() then
    raise exception 'Escribe el código de tu app de autenticación para seguir.' using errcode = '42501';
  end if;
  select * into v_sale from public.sales s where s.id = p_sale for update;
  if v_sale.id is null or not private.can_use_branch(v_sale.branch_id) then
    raise exception 'Esa venta ya no existe.' using errcode = 'P0001';
  end if;
  if v_sale.voided_at is not null then
    raise exception 'Esa venta ya está anulada.' using errcode = 'P0001';
  end if;
  v_owner := private.owns_branch(v_sale.branch_id);
  if not ((v_sale.recorded_by = v_me or v_owner) and private.shift_open(v_sale.shift_id, v_sale.business_date)) then
    raise exception 'La venta la anula quien la registró o quien es titular, mientras su turno está abierto.' using errcode = '42501';
  end if;

  update public.sales set voided_at = now(), voided_by = v_me where id = p_sale;

  -- La dueña anuló la venta de otra persona: se lo cuenta (cambia lo que espera su caja).
  if v_owner and v_sale.recorded_by is not null and v_sale.recorded_by <> v_me then
    insert into public.notifications (user_id, kind, business_id, data)
    select v_sale.recorded_by, 'sale_voided', br.business_id, jsonb_build_object(
      'person', private.full_name(v_me),
      'branch', br.name,
      'total', (select coalesce(sum(t.total), 0) from public.sale_totals t where t.sale_id = p_sale)
    )
    from public.branches br where br.id = v_sale.branch_id;
  end if;

  -- En orden de producto, igual que register_sale.
  for v_item in
    select x.product_id, sum(x.qty)::integer as qty
    from (
      select i.product_id, i.qty from public.sale_items i where i.sale_id = p_sale and i.components is null
      union all
      select (c ->> 'product_id')::uuid, (c ->> 'qty')::integer
      from public.sale_items i, jsonb_array_elements(i.components) c
      where i.sale_id = p_sale
    ) x
    group by x.product_id order by x.product_id
  loop
    update public.inventory set stock = stock + v_item.qty
    where branch_id = v_sale.branch_id and product_id = v_item.product_id and stock is not null;
  end loop;
end;
$$;

create or replace function private.activate_plan_charge(p_charge uuid)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $$
declare
  v_charge public.plan_charges;
  v_business public.businesses;
  v_settings public.billing_settings;
  v_affiliate public.affiliates;
  v_start date;
  v_first date;
  v_months smallint;
  v_paid_before boolean;
begin
  select * into v_charge from public.plan_charges c where c.id = p_charge for update;
  if v_charge.id is null then
    raise exception 'No existe el cobro %.', p_charge;
  end if;
  if v_charge.paid_at is not null then
    raise exception 'El cobro % ya se marcó pagado el %.', p_charge, v_charge.paid_at;
  end if;
  select * into v_business from public.businesses b where b.id = v_charge.business_id for update;
  v_paid_before := exists (select 1 from public.plan_charges c where c.business_id = v_business.id and c.paid_at is not null);
  -- Pagar el mismo plan antes de que venza (también durante la prueba) suma desde el día siguiente al vencimiento.
  v_start := case
    when v_business.plan = v_charge.plan and v_business.plan_until >= private.today() then v_business.plan_until + 1
    else private.today()
  end;

  update public.businesses
  set plan = v_charge.plan,
      plan_until = (v_start + case v_charge.period when 'mensual' then interval '1 month' else interval '1 year' end)::date - 1,
      trial = false
  where id = v_charge.business_id;
  -- El primer pago con precio fundador ocupa el cupo (desde hoy cuenta su año). El de recomendación, no.
  if v_charge.discount > 0 and coalesce(v_charge.discount_reason, 'fundador') = 'fundador' and v_business.founder_since is null then
    update public.businesses set founder_since = private.today() where id = v_charge.business_id;
  end if;
  select * into v_settings from public.billing_settings;
  -- Referido sin precio fundador: su primer pago suma referral_free_months meses gratis (un mes paga dos; un año, trece).
  if v_business.referred_by is not null and v_charge.discount = 0 and v_settings.referral_free_months > 0 and not v_paid_before then
    update public.businesses set plan_until = (plan_until + make_interval(months => v_settings.referral_free_months))::date
    where id = v_business.id;
  end if;

  select * into v_affiliate from public.affiliates a where a.id = v_business.referred_by and a.active;
  if v_affiliate.id is not null then
    -- Comisión % (si el afiliado tiene): la ventana empieza el día del primer pago del negocio (este, si es el primero).
    if v_affiliate.rate > 0 then
      select coalesce(min((c.paid_at at time zone 'America/La_Paz')::date), private.today()) into v_first
      from public.plan_charges c where c.business_id = v_business.id and c.paid_at is not null;
      v_months := private.commission_months(v_charge.period, private.today(),
        (v_first + make_interval(months => v_settings.referral_months))::date);
      if v_months > 0 then
        insert into public.referral_commissions (affiliate_id, charge_id, business_id, business_name, charge_bs, rate, months, amount_bs, payable_at)
        values (v_affiliate.id, v_charge.id, v_business.id, v_business.name, v_charge.amount_bs, v_affiliate.rate, v_months,
                round(v_charge.amount_bs * v_affiliate.rate * v_months / case v_charge.period when 'mensual' then 1 else 12 end),
                now() + make_interval(days => v_settings.referral_hold_days));
      end if;
    end if;
    -- Bono: en el segundo pago, o en el primero si es anual. Uno por negocio (índice único parcial).
    if v_paid_before or v_charge.period = 'anual' then
      insert into public.referral_commissions (affiliate_id, charge_id, business_id, business_name, charge_bs, kind, amount_bs, payable_at)
      values (v_affiliate.id, v_charge.id, v_business.id, v_business.name, v_charge.amount_bs, 'bono',
              round(coalesce((v_settings.referral_bonus_by_plan ->> v_charge.plan::text)::numeric, 0)
                * case when v_charge.discount > 0 and coalesce(v_charge.discount_reason, 'fundador') = 'fundador'
                    then v_settings.referral_founder_factor else 1 end),
              now() + make_interval(days => v_settings.referral_hold_days))
      on conflict (business_id) where kind = 'bono' do nothing;
    end if;
  end if;

  update public.plan_charges set paid_at = now() where id = p_charge;
end;
$$;
