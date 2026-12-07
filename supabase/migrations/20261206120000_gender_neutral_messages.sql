-- Mensajes de error sin género: «la dueña» pasa a «quien es titular» y «empleada» a «persona» o «Equipo».
-- Solo cambia el texto de los mensajes; el resto de cada función queda igual a su versión anterior.

CREATE OR REPLACE FUNCTION private.attach_sale_receipt(p_sale uuid, p_path text)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  v_sale public.sales;
  v_business uuid;
  v_owner boolean;
begin
  if not private.mfa_ok() then
    raise exception 'Escribe el código de tu app de autenticación para seguir.' using errcode = '42501';
  end if;
  select * into v_sale from public.sales s where s.id = p_sale for update;
  if v_sale.id is null or not private.can_use_branch(v_sale.branch_id) then
    raise exception 'Esa venta ya no existe.' using errcode = 'P0001';
  end if;
  v_owner := private.owns_branch(v_sale.branch_id);
  if not v_owner and v_sale.recorded_by is distinct from (select auth.uid()) then
    raise exception 'Solo quien registró la venta o quien es titular pueden adjuntar su comprobante.' using errcode = '42501';
  end if;
  if not v_owner and v_sale.receipt_path is not null then
    raise exception 'Esta venta ya tiene comprobante.' using errcode = 'P0001';
  end if;
  select b.business_id into v_business from public.branches b where b.id = v_sale.branch_id;
  if split_part(p_path, '/', 1) <> v_business::text or split_part(p_path, '/', 2) <> p_sale::text
     or not exists (select 1 from storage.objects o where o.bucket_id = 'sale-receipts' and o.name = p_path) then
    raise exception 'No encontramos la imagen del comprobante. Súbela de nuevo.' using errcode = 'P0001';
  end if;

  update public.sales set receipt_path = p_path where id = p_sale;
end;
$function$;

CREATE OR REPLACE FUNCTION private.check_employee_shifts()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
begin
  new.shift_ids := array(select distinct unnest(new.shift_ids));
  if exists (
    select 1 from unnest(new.shift_ids) as x(id)
    where not exists (select 1 from public.shifts s where s.id = x.id and s.branch_id = new.branch_id)
  ) then
    raise exception 'Ese turno es de otra sucursal. Elige turnos de la sucursal de esa persona.' using errcode = 'P0001';
  end if;
  return new;
end;
$function$;

CREATE OR REPLACE FUNCTION private.check_pending_category()
 RETURNS trigger
 LANGUAGE plpgsql
 SET search_path TO ''
AS $function$
begin
  if current_user <> 'authenticated' or private.owns_branch(new.branch_id) or private.default_expense_category(new.category) then
    return new;
  end if;
  if not exists (
    select 1 from public.expense_categories c join public.branches br on br.business_id = c.business_id
    where br.id = new.branch_id and c.approved and lower(btrim(c.name)) = lower(btrim(new.category))
  ) then
    raise exception 'Elige una categoría de la lista. Si falta, propónla y quien es titular la acepta.' using errcode = 'P0001';
  end if;
  return new;
end;
$function$;

CREATE OR REPLACE FUNCTION private.create_plan_charge(p_business uuid, p_branches integer, p_period plan_period, p_method charge_method)
 RETURNS uuid
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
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
  v_plan := case when v_branches > 1 then 'Sucursales' else 'Negocio' end;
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
$function$;

CREATE OR REPLACE FUNCTION private.on_pending_update()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  v_me uuid := (select auth.uid());
  -- Lo anotó quien lo cambia, o lo generó un gasto fijo (sin autora) y lo cambia la dueña.
  v_mine boolean := old.created_by = v_me or (old.created_by is null and private.owns_branch(old.branch_id));
begin
  if (new.amount, new.due_on) is distinct from (old.amount, old.due_on) then
    if old.created_by is null and not private.owns_branch(old.branch_id) then
      raise exception 'Solo quien es titular corrige el monto o el vencimiento de un gasto fijo.' using errcode = '42501';
    end if;
    if not v_mine then
      raise exception 'Lo anotó otra persona: solo ella corrige el monto o el vencimiento.' using errcode = '42501';
    end if;
  end if;
  if new.canceled_at is not null and old.canceled_at is null and not v_mine then
    raise exception 'Lo anotó otra persona: solo ella lo cancela.' using errcode = '42501';
  end if;
  if new.due_on is not null and new.due_on < old.owed_on then
    raise exception 'El vencimiento no puede ser antes del día que tocaba pagar.' using errcode = 'P0001';
  end if;
  if new.amount < private.pending_paid(old.id) then
    raise exception 'El monto no puede ser menor que lo que ya se pagó.' using errcode = 'P0001';
  end if;
  if new.canceled_at is not null then
    new.canceled_at := now();
    new.canceled_by := v_me;
  end if;
  return new;
end;
$function$;

CREATE OR REPLACE FUNCTION private.pay_pending_expense(p_payment uuid, p_pending uuid, p_amount numeric, p_shift uuid DEFAULT NULL::uuid)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  v public.pending_expenses;
  v_amount numeric(12, 2) := round(p_amount, 2);
  v_balance numeric(12, 2);
  v_owner boolean;
  v_own_salary boolean;
  v_expense uuid;
begin
  if not private.mfa_ok() then
    raise exception 'Escribe el código de tu app de autenticación para seguir.' using errcode = '42501';
  end if;
  select * into v from public.pending_expenses p where p.id = p_pending for update;
  if v.id is null or not private.can_use_branch(v.branch_id) then
    raise exception 'Ese pendiente ya no existe.' using errcode = 'P0001';
  end if;
  -- El mismo pago enviado dos veces (doble clic, reintento): ya quedó guardado.
  if exists (select 1 from public.pending_payments x where x.id = p_payment) then
    return;
  end if;
  if v.canceled_at is not null then
    raise exception 'Ese pendiente está cancelado.' using errcode = 'P0001';
  end if;
  if v_amount is null or v_amount <= 0 then
    raise exception 'Escribe cuánto pagas.' using errcode = 'P0001';
  end if;
  v_balance := v.amount - private.pending_paid(v.id);
  if v_amount > v_balance then
    raise exception 'Es más de lo que falta pagar.' using errcode = 'P0001';
  end if;
  v_owner := private.owns_branch(v.branch_id);
  v_own_salary := v.employee_id is not null
    and exists (select 1 from public.employees e where e.id = v.employee_id and e.person_id = (select auth.uid()));
  if v.payer = 'dueña' and not v_owner and not v_own_salary then
    raise exception 'Este pago lo hace quien es titular.' using errcode = '42501';
  end if;
  if not v_owner and v_amount <> v_balance then
    raise exception 'Salda el monto completo: falta Bs %.', to_char(v_balance, 'FM999990D00') using errcode = 'P0001';
  end if;

  if p_shift is not null then
    -- De la caja: como cualquier gasto, solo quien trabaja en la sucursal y con el turno abierto
    -- (require_open_shift lo exige y pone el día del turno).
    if not private.works_in_branch(v.branch_id) then
      raise exception 'Para pagar de la caja tienes que trabajar en esta sucursal.' using errcode = '42501';
    end if;
    insert into public.expenses (branch_id, shift_id, concept, category, amount, owed_on)
    values (v.branch_id, p_shift, v.concept, v.category, v_amount, v.owed_on)
    returning id into v_expense;
  elsif not (v_owner or v_own_salary) then
    raise exception 'Solo quien es titular registra pagos fuera de la caja.' using errcode = '42501';
  end if;

  insert into public.pending_payments (id, pending_id, branch_id, amount, expense_id)
  values (p_payment, v.id, v.branch_id, v_amount, v_expense);
end;
$function$;

CREATE OR REPLACE FUNCTION private.pay_pending_from_pocket(p_payment uuid, p_pending uuid, p_amount numeric)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  v public.pending_expenses;
  v_amount numeric(12, 2) := round(p_amount, 2);
  v_employee uuid;
begin
  if not private.mfa_ok() then
    raise exception 'Escribe el código de tu app de autenticación para seguir.' using errcode = '42501';
  end if;
  select * into v from public.pending_expenses p where p.id = p_pending for update;
  if v.id is null or not private.can_use_branch(v.branch_id) then
    raise exception 'Ese pendiente ya no existe.' using errcode = 'P0001';
  end if;
  if exists (select 1 from public.pending_payments x where x.id = p_payment) then
    return;
  end if;
  if v.canceled_at is not null then
    raise exception 'Ese pendiente está cancelado.' using errcode = 'P0001';
  end if;
  if v.payer = 'dueña' or v.reimbursement or v.employee_id is not null then
    raise exception 'Este pago lo hace quien es titular.' using errcode = '42501';
  end if;
  if private.owns_branch(v.branch_id) then
    raise exception 'Tú lo pagas con «Pagar», fuera de la caja.' using errcode = 'P0001';
  end if;
  select e.id into v_employee from public.employees e
  where e.person_id = (select auth.uid()) and e.branch_id = v.branch_id and e.status = 'activo';
  if v_employee is null then
    raise exception 'Solo quien trabaja en esta sucursal paga de su bolsillo.' using errcode = '42501';
  end if;
  if v_amount is null or v_amount <= 0 then
    raise exception 'Escribe cuánto pagaste.' using errcode = 'P0001';
  end if;
  if v_amount > v.amount - private.pending_paid(v.id) then
    raise exception 'Es más de lo que falta pagar.' using errcode = 'P0001';
  end if;

  insert into public.pending_payments (id, pending_id, branch_id, amount, expense_id)
  values (p_payment, v.id, v.branch_id, v_amount, null);
  insert into public.pending_expenses (id, branch_id, owed_on, concept, category, amount, created_by, employee_id, payer, reimbursement)
  values (p_payment, v.branch_id, private.today(), left('Reembolso: ' || v.concept, 120), 'Reembolsos', v_amount, (select auth.uid()), v_employee, 'dueña', true);
end;
$function$;

CREATE OR REPLACE FUNCTION private.require_open_shift()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  v_me uuid := (select auth.uid());
  v_date date;
  v_opened_by uuid;
begin
  if not private.works_in_branch(new.branch_id) then
    raise exception 'Solo quien trabaja en esta sucursal registra ventas y gastos. Para hacerlo tú, agrégate en Equipo.'
      using errcode = '42501';
  end if;
  select c.business_date, c.opened_by into v_date, v_opened_by from public.shift_closes c
  where c.shift_id = new.shift_id and c.status = 'en-curso';
  if v_date is null then
    raise exception 'El turno no está abierto. Ábrelo en Turnos para registrar movimientos.' using errcode = 'P0001';
  end if;
  if tg_table_name = 'sales' and v_opened_by is distinct from v_me and not exists (
    select 1 from public.employees e
    where e.branch_id = new.branch_id and e.person_id = v_me and e.status = 'activo' and new.shift_id = any (e.shift_ids)
  ) then
    raise exception 'Ese turno es de otra persona. Abre tu turno para vender.' using errcode = 'P0001';
  end if;
  new.business_date := v_date;
  return new;
end;
$function$;

CREATE OR REPLACE FUNCTION private.transfer_ownership(p_employee uuid)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  v_me uuid := (select auth.uid());
  v_emp public.employees;
  v_business public.businesses;
  v_me_profile public.profiles;
begin
  if not private.mfa_ok() then
    raise exception 'Escribe el código de tu app de autenticación para seguir.' using errcode = '42501';
  end if;
  select * into v_emp from public.employees e where e.id = p_employee for update;
  if v_emp.id is null or not private.is_owner(v_emp.business_id) then
    raise exception 'Solo quien administra el negocio puede pasar la propiedad.' using errcode = '42501';
  end if;
  if v_emp.status <> 'activo' or v_emp.person_id is null then
    raise exception 'Solo se puede pasar a alguien que ya aceptó la invitación al equipo.' using errcode = 'P0001';
  end if;
  if v_emp.person_id = v_me then
    raise exception 'Ya eres titular de este negocio.' using errcode = 'P0001';
  end if;

  select * into v_business from public.businesses b where b.id = v_emp.business_id for update;
  select * into v_me_profile from public.profiles p where p.id = v_me;
  -- Una ficha vieja con el correo de la dueña (de antes de ser dueña) chocaría con el índice único por correo.
  delete from public.employees e
  where e.business_id = v_business.id and lower(e.email) = lower(v_me_profile.email) and e.id <> v_emp.id;

  update public.businesses set owner_id = v_emp.person_id where id = v_business.id;
  update public.employees
  set person_id = v_me,
      email = v_me_profile.email,
      first_name = coalesce(nullif(btrim(v_me_profile.first_name), ''), split_part(v_me_profile.email, '@', 1)),
      last_name = v_me_profile.last_name,
      job_title = ''
  where id = v_emp.id;

  perform private.notify(v_emp.person_id, 'ownership', v_business.id, null, jsonb_build_object(
    'business', v_business.name,
    'person', private.full_name(v_me)
  ));
end;
$function$;

CREATE OR REPLACE FUNCTION private.void_sale(p_sale uuid)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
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

  if private.effective_plan((select br.business_id from public.branches br where br.id = v_sale.branch_id)) = 'Gratis' then
    return;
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
$function$;

CREATE OR REPLACE FUNCTION public.ai_ideas_quota(p_business uuid)
 RETURNS integer
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
begin
  if not private.mfa_ok() then
    raise exception 'Escribe el código de tu app de autenticación para seguir.' using errcode = '42501';
  end if;
  if not private.is_owner(p_business) then
    raise exception 'Solo quien es titular pide ideas para su negocio.' using errcode = '42501';
  end if;
  if private.effective_plan(p_business) = 'Gratis' then
    raise exception 'Las ideas con IA son del plan Negocio.' using errcode = '42501';
  end if;
  return private.ai_ideas_left(p_business);
end;
$function$;

CREATE OR REPLACE FUNCTION public.start_trial(p_business uuid)
 RETURNS date
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  v_days smallint := public.trial_offer(p_business);
  v_until date;
begin
  if not private.mfa_ok() then
    raise exception 'Escribe el código de tu app de autenticación para seguir.' using errcode = '42501';
  end if;
  if v_days is null then
    raise exception 'Este negocio no puede activar la prueba: es solo para quien es titular, en Gratis y una vez por persona.' using errcode = 'P0001';
  end if;
  -- Una sola vez por persona: si ya estaba (dos clics seguidos), no inserta.
  insert into private.trials (person_id) values ((select auth.uid())) on conflict do nothing;
  if not found then
    raise exception 'Ya usaste tu prueba gratis del plan Negocio.' using errcode = 'P0001';
  end if;
  update public.businesses
  set plan = 'Negocio', plan_until = private.today() + v_days - 1, trial = true
  where id = p_business
  returning plan_until into v_until;
  return v_until;
end;
$function$;

CREATE OR REPLACE FUNCTION public.wa_set_paused(p_business uuid, p_paused boolean)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
begin
  if not private.mfa_ok() then
    raise exception 'Escribe el código de tu app de autenticación para seguir.' using errcode = '42501';
  end if;
  if not private.is_owner(p_business) then
    raise exception 'Solo quien es titular pausa el asistente.' using errcode = '42501';
  end if;
  update public.wa_accounts set paused_at = case when p_paused then now() end where business_id = p_business;
end;
$function$;
