-- notify_stock_move corre también en stock_deliveries, que no tiene approved_by ni kind: leer new.approved_by o new.kind
-- ahí falla («record "new" has no field»), y con eso fallaba todo envío de stock a una sucursal donde trabaja otra
-- persona (crear producto, activar el stock, enviar stock). Se leen con to_jsonb, como ya se hacía con loss_kind.
create or replace function private.notify_stock_move() returns trigger
language plpgsql security definer set search_path = ''
as $$
declare
  v_me uuid := (select auth.uid());
  v_row jsonb := to_jsonb(new);
  v_owner uuid;
  v_data jsonb;
begin
  -- Sin sesión (seed, tareas de la base) no se avisa; un movimiento aprobado ya avisó al pedirse.
  if v_me is null or (v_row ->> 'approved_by') is not null then
    return null;
  end if;
  select b.owner_id into v_owner
  from public.branches br join public.businesses b on b.id = br.business_id
  where br.id = new.branch_id;

  v_data := jsonb_build_object(
    'person', private.full_name(v_me),
    'product', (select p.name from public.products p where p.id = new.product_id),
    'kind', case tg_table_name when 'stock_deliveries' then 'entrada' else v_row ->> 'kind' end,
    -- Con signo: lo que suma o resta.
    'qty', new.qty,
    'branch', (select br.name from public.branches br where br.id = new.branch_id),
    'reason', new.reason,
    'loss', v_row ->> 'loss_kind',
    'pending', tg_table_name = 'stock_deliveries'
  );

  insert into public.notifications (user_id, kind, business_id, data)
  select r.id, 'stock_move', new.business_id, v_data || jsonb_build_object('self', r.id = v_me)
  from (
    select v_owner as id
    union
    -- El equipo ya recibe el envío por confirmar (stock_delivery).
    select e.person_id from public.employees e
    where tg_table_name = 'stock_movements'
      and e.branch_id = new.branch_id and e.status = 'activo' and e.person_id is not null and e.person_id <> v_me
  ) r
  where r.id is not null;
  return null;
end;
$$;
revoke execute on function private.notify_stock_move() from public, anon, authenticated;
