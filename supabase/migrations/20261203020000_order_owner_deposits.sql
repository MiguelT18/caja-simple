-- Pedidos: parte del pago puede recibirla la dueña, fuera de la caja (el cliente le transfiere o se lo da en mano).
-- Un adelanto «a la dueña» (to_owner) va sin turno: cuenta para lo que falta cobrar del pedido, pero no para el arqueo
-- (shiftCash y el aviso de cierre filtran por turno). Al cobrar el pedido, charge_order sigue aplicando todo el
-- adelanto en el turno: la caja recibe solo el saldo, así que cuadra igual venga de la caja o de la dueña.
-- Lo anota quien trabaja en la sucursal o la dueña.

alter table public.order_deposits
  add column to_owner boolean not null default false,
  alter column shift_id drop not null,
  add constraint order_deposits_shift_or_owner check (to_owner or shift_id is not null);

drop function public.add_order_deposit(uuid, uuid, uuid, numeric, public.payment_method);
drop function private.add_order_deposit(uuid, uuid, uuid, numeric, public.payment_method);
drop function public.refund_order_deposit(uuid, uuid, uuid);
drop function private.refund_order_deposit(uuid, uuid, uuid);

-- Recibir un adelanto: a la caja del turno abierto (hay que trabajar ahí) o a la dueña (sin turno).
create function private.add_order_deposit(p_id uuid, p_order uuid, p_shift uuid, p_amount numeric, p_payment public.payment_method, p_to_owner boolean)
returns void
language plpgsql security definer set search_path = ''
as $$
declare
  v_order public.orders;
  v_date date;
begin
  if not private.mfa_ok() then
    raise exception 'Escribe el código de tu app de autenticación para seguir.' using errcode = '42501';
  end if;
  if exists (select 1 from public.order_deposits d where d.id = p_id) then
    return;
  end if;
  select * into v_order from public.orders o where o.id = p_order for update;
  if not found or not private.can_use_branch(v_order.branch_id) then
    raise exception 'Ese pedido ya no existe.' using errcode = 'P0001';
  end if;
  if v_order.sale_id is not null then
    raise exception 'Ese pedido ya se cobró.' using errcode = 'P0001';
  end if;
  if p_amount is null or p_amount <= 0 then
    raise exception 'El adelanto tiene que ser mayor a cero.' using errcode = 'P0001';
  end if;
  if p_to_owner then
    insert into public.order_deposits (id, order_id, branch_id, shift_id, business_date, kind, amount, payment_method, to_owner)
    values (p_id, p_order, v_order.branch_id, null, private.today(), 'adelanto', round(p_amount, 2), p_payment, true);
    return;
  end if;
  v_date := private.my_open_close(v_order.branch_id, p_shift);
  insert into public.order_deposits (id, order_id, branch_id, shift_id, business_date, kind, amount, payment_method)
  values (p_id, p_order, v_order.branch_id, p_shift, v_date, 'adelanto', round(p_amount, 2), p_payment);
end;
$$;

-- Devolver todo el adelanto: lo que entró a la caja sale de la caja del turno abierto (en efectivo); lo que recibió la
-- dueña lo devuelve ella (queda anotado sin turno). Después el pedido se puede descartar.
create function private.refund_order_deposit(p_id uuid, p_order uuid, p_shift uuid) returns void
language plpgsql security definer set search_path = ''
as $$
declare
  v_order public.orders;
  v_till numeric;
  v_owner numeric;
begin
  if not private.mfa_ok() then
    raise exception 'Escribe el código de tu app de autenticación para seguir.' using errcode = '42501';
  end if;
  if exists (select 1 from public.order_deposits d where d.id = p_id) then
    return;
  end if;
  select * into v_order from public.orders o where o.id = p_order for update;
  if not found or not private.can_use_branch(v_order.branch_id) then
    raise exception 'Ese pedido ya no existe.' using errcode = 'P0001';
  end if;
  select coalesce(sum(d.amount) filter (where not d.to_owner), 0), coalesce(sum(d.amount) filter (where d.to_owner), 0)
  into v_till, v_owner
  from public.order_deposits d where d.order_id = p_order;
  if v_order.sale_id is not null or v_till + v_owner <= 0 then
    raise exception 'Ese pedido no tiene adelanto por devolver.' using errcode = 'P0001';
  end if;
  if v_till > 0 then
    insert into public.order_deposits (id, order_id, branch_id, shift_id, business_date, kind, amount, payment_method)
    values (p_id, p_order, v_order.branch_id, p_shift, private.my_open_close(v_order.branch_id, p_shift), 'devuelto', -v_till, 'efectivo');
  end if;
  if v_owner > 0 then
    insert into public.order_deposits (id, order_id, branch_id, shift_id, business_date, kind, amount, payment_method, to_owner)
    values (case when v_till > 0 then gen_random_uuid() else p_id end, p_order, v_order.branch_id, null, private.today(), 'devuelto', -v_owner, 'efectivo', true);
  end if;
end;
$$;

create function public.add_order_deposit(p_id uuid, p_order uuid, p_shift uuid, p_amount numeric, p_payment public.payment_method, p_to_owner boolean)
returns void language sql security invoker set search_path = ''
as $$ select private.add_order_deposit(p_id, p_order, p_shift, p_amount, p_payment, p_to_owner) $$;
create function public.refund_order_deposit(p_id uuid, p_order uuid, p_shift uuid)
returns void language sql security invoker set search_path = ''
as $$ select private.refund_order_deposit(p_id, p_order, p_shift) $$;

revoke execute on function private.add_order_deposit(uuid, uuid, uuid, numeric, public.payment_method, boolean), public.add_order_deposit(uuid, uuid, uuid, numeric, public.payment_method, boolean),
  private.refund_order_deposit(uuid, uuid, uuid), public.refund_order_deposit(uuid, uuid, uuid) from public, anon;
grant execute on function private.add_order_deposit(uuid, uuid, uuid, numeric, public.payment_method, boolean), public.add_order_deposit(uuid, uuid, uuid, numeric, public.payment_method, boolean),
  private.refund_order_deposit(uuid, uuid, uuid), public.refund_order_deposit(uuid, uuid, uuid) to authenticated;
