-- Ventas (IDEAS.md, tarea 5):
-- 1. Se vende solo en el turno propio: el turno abierto tiene que ser uno de los de quien vende (employees.shift_ids) o
--    haberlo abierto ella. Antes bastaba con que la sucursal tuviera un turno abierto, de quien fuera. Los gastos siguen
--    como estaban.
-- 2. La dueña también anula ventas, mientras el turno de la venta sigue abierto (así el cierre ya la incluye); quien la
--    registró recibe un aviso.
-- 3. Ventas en vivo para quien trabaja en la sucursal: las ventas también se anuncian en «sucursal:<id>», que puede
--    escuchar quien usa esa sucursal (el canal del negocio sigue siendo solo de la dueña).

alter type public.notification_kind add value if not exists 'sale_voided';

-- 1. Vender en el turno propio ---------------------------------------------------------------------------------------

create or replace function private.require_open_shift() returns trigger
language plpgsql security definer set search_path = ''
as $$
declare
  v_me uuid := (select auth.uid());
  v_date date;
  v_opened_by uuid;
begin
  if not private.works_in_branch(new.branch_id) then
    raise exception 'Solo quien trabaja en esta sucursal registra ventas y gastos. Para hacerlo tú, agrégate como empleada en Empleados.'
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
$$;

-- 2. La dueña también anula -------------------------------------------------------------------------------------------

create or replace function private.void_sale(p_sale uuid) returns void
language plpgsql security definer set search_path = ''
as $$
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
    raise exception 'La venta la anula quien la registró o la dueña, mientras su turno está abierto.' using errcode = '42501';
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
$$;

-- 3. Ventas en vivo por sucursal --------------------------------------------------------------------------------------

create or replace function private.watch_topic(p_topic text) returns boolean
language sql stable security definer set search_path = ''
as $$
  select private.mfa_ok() and (
    (p_topic ~ '^negocio:[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' and private.is_owner(substr(p_topic, 9)::uuid))
    or (p_topic ~ '^sucursal:[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' and private.can_use_branch(substr(p_topic, 10)::uuid))
  )
$$;

-- Lo mismo que broadcast_till, en el canal de la sucursal (solo ventas: lo que muestra Ventas en vivo).
create function private.broadcast_branch_sale() returns trigger
language plpgsql security definer set search_path = ''
as $$
declare
  v_branch uuid := coalesce(new.branch_id, old.branch_id);
begin
  begin
    perform realtime.send(jsonb_build_object('branch', v_branch, 'op', lower(tg_op)), tg_table_name, 'sucursal:' || v_branch, true);
  exception when others then
    raise warning 'broadcast_branch_sale: %', sqlerrm;
  end;
  return null;
end;
$$;
revoke execute on function private.broadcast_branch_sale() from public, anon, authenticated;
create trigger sales_broadcast_branch after insert or update on public.sales
  for each row execute function private.broadcast_branch_sale();
