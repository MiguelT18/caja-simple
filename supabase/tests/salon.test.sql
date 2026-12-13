-- Reglas de mesas y cocina. Corre con `pnpm dlx supabase@3.0.0 test db` (o psql) sobre la base local; todo se deshace.
begin;
create extension if not exists pgtap with schema extensions;
set search_path = public, extensions;
select plan(30);

-- Datos -----------------------------------------------------------------------------------------------------------

insert into auth.users (instance_id, id, aud, role, email, encrypted_password, email_confirmed_at, raw_app_meta_data,
  raw_user_meta_data, created_at, updated_at, confirmation_token, recovery_token, email_change_token_new, email_change)
select '00000000-0000-0000-0000-000000000000', id, 'authenticated', 'authenticated', email, '', now(), '{}',
  jsonb_build_object('first_name', split_part(email, '@', 1), 'last_name', 'Prueba'), now(), now(), '', '', '', ''
from (values
  ('10000000-0000-4000-a000-000000000001'::uuid, 'duena@salon.test'),
  ('10000000-0000-4000-a000-000000000002'::uuid, 'cajero@salon.test'),
  ('10000000-0000-4000-a000-000000000003'::uuid, 'mesero@salon.test'),
  ('10000000-0000-4000-a000-000000000004'::uuid, 'otro@salon.test')
) u (id, email);

create function pg_temp.as_user(n int) returns void language sql as $$
  select set_config('request.jwt.claims', json_build_object('sub', '10000000-0000-4000-a000-00000000000' || n, 'role', 'authenticated', 'aal', 'aal1')::text, true)
$$;

select pg_temp.as_user(1);
set local role authenticated;
select public.create_business(p_name => 'Prueba Salón', p_slug => 'prueba-salon', p_branch_name => 'Local', p_branch_slug => 'local',
  p_branch_address => 'Calle 1', p_shifts => '[{"name": "Día", "start": "00:00", "end": "23:59", "tone": "morning"}]',
  p_kind => 'restaurante', p_description => 'Negocio de prueba para las reglas del salón.', p_listed => false);
reset role;
update public.businesses set plan = 'Negocio', plan_until = private.today() + 30 where slug = 'prueba-salon';

create temp table ids as
select b.id as business, br.id as branch, s.id as shift from public.businesses b
join public.branches br on br.business_id = b.id join public.shifts s on s.branch_id = br.id where b.slug = 'prueba-salon';
grant select on ids to authenticated, anon;

insert into public.employees (business_id, branch_id, person_id, email, shift_ids, handles_cash, status)
select business, branch, '10000000-0000-4000-a000-000000000002'::uuid, 'cajero@salon.test', array[shift], true, 'activo'::public.employee_status from ids
union all
select business, branch, '10000000-0000-4000-a000-000000000003'::uuid, 'mesero@salon.test', array[shift], false, 'activo'::public.employee_status from ids;
update public.employees set status = 'activo'::public.employee_status where business_id = (select business from ids);

insert into public.stations (id, business_id, name) select '20000000-0000-4000-a000-000000000001'::uuid, business, 'Parrilla' from ids;
insert into public.stations (id, business_id, name) select '20000000-0000-4000-a000-000000000002'::uuid, business, 'Cocina' from ids;
insert into public.products (id, business_id, name, station_id)
select p.id, ids.business, p.name, p.station from ids, (values
  ('30000000-0000-4000-a000-000000000001'::uuid, 'Pacú', '20000000-0000-4000-a000-000000000001'::uuid),
  ('30000000-0000-4000-a000-000000000002'::uuid, 'Papas', '20000000-0000-4000-a000-000000000002'::uuid),
  ('30000000-0000-4000-a000-000000000003'::uuid, 'Gaseosa', null),
  ('30000000-0000-4000-a000-000000000004'::uuid, 'Pacú con papas', null)
) p (id, name, station);
insert into public.product_components (business_id, combo_id, component_id, qty) select ids.business, c.* from ids, (values
  ('30000000-0000-4000-a000-000000000004'::uuid, '30000000-0000-4000-a000-000000000001'::uuid, 1),
  ('30000000-0000-4000-a000-000000000004', '30000000-0000-4000-a000-000000000002', 1)) c (combo, component, qty);
insert into public.inventory (business_id, branch_id, product_id, price, stock)
select ids.business, ids.branch, p.id, p.price, p.stock from ids, (values
  ('30000000-0000-4000-a000-000000000001'::uuid, 50, null::int), ('30000000-0000-4000-a000-000000000002', 10, null),
  ('30000000-0000-4000-a000-000000000003', 8, 1), ('30000000-0000-4000-a000-000000000004', 55, null)
) p (id, price, stock);
insert into public.dining_tables (id, business_id, branch_id, name)
select '40000000-0000-4000-a000-000000000001'::uuid, business, branch, 'Mesa 1' from ids
union all select '40000000-0000-4000-a000-000000000002'::uuid, business, branch, 'Mesa 2' from ids;

-- El mesero atiende ----------------------------------------------------------------------------------------------

select pg_temp.as_user(3);
set local role authenticated;
select is(public.open_tab('50000000-0000-4000-a000-000000000001', (select branch from ids), '40000000-0000-4000-a000-000000000001'),
  '50000000-0000-4000-a000-000000000001'::uuid, 'El mesero abre una cuenta en la mesa');
select is(public.open_tab('50000000-0000-4000-a000-000000000009', (select branch from ids), '40000000-0000-4000-a000-000000000001'),
  '50000000-0000-4000-a000-000000000001'::uuid, 'Una mesa ocupada devuelve la cuenta que ya existe');
select public.send_ticket('60000000-0000-4000-a000-000000000001', '50000000-0000-4000-a000-000000000001',
  '[{"productId": "30000000-0000-4000-a000-000000000004", "qty": 2, "note": "sin ensalada"},
    {"productId": "30000000-0000-4000-a000-000000000003", "qty": 3}]');
select public.send_ticket('60000000-0000-4000-a000-000000000001', '50000000-0000-4000-a000-000000000001',
  '[{"productId": "30000000-0000-4000-a000-000000000003", "qty": 9}]');
select is((select count(*)::int from public.order_items), 2, 'Reenviar la misma comanda no duplica');
select is((select string_agg(name || ' x' || qty, ', ' order by station_id) from public.order_tasks), 'Pacú x2, Papas x2',
  'Un combo se reparte entre las estaciones de lo que incluye');
select ok((select delivered_at is not null from public.order_items where name = 'Gaseosa'), 'Sin estación: entregado al enviar');
select throws_ok($$ select public.set_task_status((select id from public.order_tasks limit 1), 'listo') $$, '42501', null,
  'El mesero no marca platos listos');
select throws_ok($$ insert into public.shift_closes (shift_id, branch_id, opening) select shift, branch, 0 from ids $$, null, null,
  'El mesero no abre la caja');
select throws_ok($$ select public.void_item((select id from public.order_items where name = 'Gaseosa'), 1, 'x') $$, '42501', null,
  'El mesero no anula');
select lives_ok($$ select public.request_void((select id from public.order_items where name = 'Gaseosa'), 'Error del mesero') $$,
  'El mesero pide la anulación');

-- La estación vincula su pantalla ---------------------------------------------------------------------------------

reset role;
select pg_temp.as_user(1);
set local role authenticated;
create temp table code as select public.create_station_code('20000000-0000-4000-a000-000000000001', (select branch from ids)) as code;
grant select on code to anon;
reset role;
select set_config('request.jwt.claims', '', true);
set local role anon;
select is(public.pair_station((select code from code), repeat('a', 40)), true, 'La pantalla se vincula con el código');
select is(public.pair_station((select code from code), repeat('b', 40)), false, 'El código sirve una sola vez');
select is(jsonb_array_length(public.station_board(repeat('a', 40)) -> 'tasks'), 1, 'La parrilla ve solo lo suyo');
select is(public.station_board(repeat('z', 40)), null, 'Un token inventado no ve nada');
select lives_ok($$ select public.station_set_status(repeat('a', 40),
  (select (public.station_board(repeat('a', 40)) -> 'tasks' -> 0 ->> 'id')::uuid), 'listo') $$, 'La pantalla marca listo');
select throws_ok($$ select * from public.order_items $$, '42501', null, 'Sin sesión no se leen tablas');
select is(public.table_view((select 'x')), null, 'Un QR inventado no muestra nada');

-- La caja cobra -------------------------------------------------------------------------------------------------

reset role;
select pg_temp.as_user(2);
set local role authenticated;
insert into public.shift_closes (shift_id, branch_id, opening) select shift, branch, 100 from ids;
select lives_ok($$ select public.void_item((select id from public.order_items where name = 'Gaseosa' and voided_at is null), 1, 'El cliente cambió de idea') $$,
  'La caja anula una unidad');
select is((select sum(qty)::int from public.order_items where name = 'Gaseosa' and voided_at is null), 2, 'Quedan las otras dos');
reset role;
update public.inventory set price = 99 where product_id = '30000000-0000-4000-a000-000000000004';
set local role authenticated;
select throws_ok($$ update public.shift_closes set status = 'cerrado', counted = 100 where status = 'en-curso' and branch_id = (select branch from ids) $$,
  'P0001', null, 'El último turno del día no se cierra con cuentas abiertas');
select throws_ok($$ select public.charge_order('50000000-0000-4000-a000-000000000001', '70000000-0000-4000-a000-000000000009',
  (select shift from ids), 'efectivo', '[]'::jsonb) $$, null, null, 'Una cuenta de mesa no se cobra como encargo');
select lives_ok($$ select public.charge_tab('50000000-0000-4000-a000-000000000001', '70000000-0000-4000-a000-000000000001',
  (select shift from ids), 'qr', 20) $$, 'La caja cobra con pago combinado, aunque el stock no alcance');
select is(public.charge_tab('50000000-0000-4000-a000-000000000001', '70000000-0000-4000-a000-000000000001', (select shift from ids), 'qr', 20),
  '70000000-0000-4000-a000-000000000001'::uuid, 'Reintentar el cobro devuelve la misma venta');
select is((select total from public.sale_totals where sale_id = '70000000-0000-4000-a000-000000000001'), 126.00,
  'La venta usa los precios congelados (2 x 55 + 2 x 8)');
select is((select cash_part from public.sales where id = '70000000-0000-4000-a000-000000000001'), 20.00, 'Guarda la parte en efectivo');
select is((select status from public.orders where id = '50000000-0000-4000-a000-000000000001'), 'cobrada', 'La mesa queda libre');
select lives_ok($$ update public.shift_closes set status = 'cerrado', counted = 120 where status = 'en-curso' and branch_id = (select branch from ids) $$,
  'Sin cuentas abiertas, el turno se cierra');

-- El mesero no ve el dinero; los topes ---------------------------------------------------------------------------

reset role;
select pg_temp.as_user(3);
set local role authenticated;
select is((select count(*)::int from public.sales), 0, 'El mesero no lee ventas');

reset role;
select throws_ok($$ insert into public.employees (business_id, branch_id, email, shift_ids, handles_cash)
  select business, branch, 'm' || n || '@salon.test', array[shift], false from ids, generate_series(1, 5) n $$,
  'P0001', null, 'Caja incluye hasta 5 meseros');
select lives_ok($$ insert into public.employees (business_id, branch_id, email, shift_ids, handles_cash)
  select business, branch, 'c' || n || '@salon.test', array[shift], true from ids, generate_series(1, 2) n $$,
  'Los meseros no ocupan los 3 puestos de caja');
select throws_ok($$ insert into public.employees (business_id, branch_id, email, shift_ids) select business, branch, 'c9@salon.test', array[shift] from ids $$,
  'P0001', null, 'El cuarto puesto de caja no entra');

select * from finish();
rollback;
