-- Mesas, cuentas abiertas, comandas, estaciones de cocina, porciones del día y carta por QR (IDEAS.md).
-- Ver docs/modelo-de-datos.md › Mesas y cocina.
--
-- Una cuenta es un pedido abierto (public.orders) con kind = 'cuenta'; los encargos (kind = 'encargo') siguen igual.
-- Sus líneas van en order_items (lo que se cobra) y order_tasks (lo que se prepara: un combo se reparte entre
-- estaciones). Nada de esto se escribe desde la API: solo con las funciones de abajo, que validan persona y estado.
-- La venta se registra al cobrar (charge_tab), con la misma register_sale de siempre.

-- Tablas -------------------------------------------------------------------------------------------------------------

create table public.dining_tables (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null,
  branch_id uuid not null,
  name text not null check (char_length(btrim(name)) between 1 and 30),
  sort integer not null default 0,
  active boolean not null default true,
  -- El QR de la mesa: se puede renovar.
  public_token text not null unique default replace(gen_random_uuid()::text, '-', ''),
  called_at timestamptz,
  call_kind text check (call_kind in ('mesero', 'cuenta')),
  created_at timestamptz not null default now(),
  foreign key (branch_id, business_id) references public.branches (id, business_id) on delete cascade
);
create index dining_tables_branch_idx on public.dining_tables (branch_id, sort);
create index dining_tables_business_idx on public.dining_tables (business_id);

-- Las estaciones son del negocio (como el catálogo); cada pantalla se vincula a una estación en una sucursal.
create table public.stations (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references public.businesses (id) on delete cascade,
  name text not null check (char_length(btrim(name)) between 1 and 30),
  sort integer not null default 0,
  -- Canal de Realtime de sus pantallas: solo avisa «cambió», sin datos.
  channel_key uuid not null default gen_random_uuid(),
  created_at timestamptz not null default now(),
  unique (id, business_id)
);
create index stations_business_idx on public.stations (business_id, sort);

create table public.station_devices (
  id uuid primary key default gen_random_uuid(),
  station_id uuid not null references public.stations (id) on delete cascade,
  branch_id uuid not null references public.branches (id) on delete cascade,
  -- sha256 del token que guarda la pantalla en una cookie; null hasta vincularla.
  token_hash text unique,
  pair_code text unique,
  pair_expires_at timestamptz,
  created_by uuid default auth.uid() references public.profiles (id) on delete set null,
  created_at timestamptz not null default now(),
  last_seen_at timestamptz,
  revoked_at timestamptz
);
create index station_devices_station_idx on public.station_devices (station_id);
create index station_devices_branch_idx on public.station_devices (branch_id);
create index station_devices_created_by_idx on public.station_devices (created_by);

alter table public.products add column station_id uuid;
alter table public.products add foreign key (station_id, business_id)
  references public.stations (id, business_id) on delete set null (station_id);
create index products_station_idx on public.products (station_id);
grant update (station_id) on public.products to authenticated;

alter table public.orders
  add column kind text not null default 'encargo' check (kind in ('encargo', 'cuenta')),
  add column table_id uuid references public.dining_tables (id) on delete set null,
  add column status text check (status in ('abierta', 'por_cobrar', 'cobrada', 'anulada')),
  add column guests smallint check (guests between 1 and 99),
  add column waiter_id uuid references public.profiles (id) on delete set null,
  add column business_day date,
  add column bill_requested_at timestamptz,
  add column claims_paid_at timestamptz,
  add column closed_at timestamptz,
  add column void_reason text check (char_length(void_reason) <= 120),
  add constraint orders_tab_status check ((kind = 'cuenta') = (status is not null));
-- Una mesa tiene como máximo una cuenta abierta: gana quien llega primero.
create unique index orders_one_open_per_table on public.orders (table_id) where status in ('abierta', 'por_cobrar');
create index orders_tabs_idx on public.orders (branch_id, status) where kind = 'cuenta';
create index orders_tabs_day_idx on public.orders (branch_id, business_day) where kind = 'cuenta';
create index orders_table_idx on public.orders (table_id);
create index orders_waiter_idx on public.orders (waiter_id);

-- Mesas adicionales de una cuenta (grupo grande, mesas juntadas).
create table public.order_tables (
  order_id uuid not null references public.orders (id) on delete cascade,
  table_id uuid not null references public.dining_tables (id) on delete cascade,
  branch_id uuid not null references public.branches (id) on delete cascade,
  primary key (order_id, table_id)
);
create index order_tables_table_idx on public.order_tables (table_id);
create index order_tables_branch_idx on public.order_tables (branch_id);

-- Comandas: cada envío a cocina. El id lo manda el navegador (reintentar no duplica).
create table public.order_tickets (
  id uuid primary key,
  order_id uuid not null references public.orders (id) on delete cascade,
  branch_id uuid not null references public.branches (id) on delete cascade,
  number integer not null,
  sent_by uuid default auth.uid() references public.profiles (id) on delete set null,
  sent_at timestamptz not null default now()
);
create index order_tickets_order_idx on public.order_tickets (order_id);
create index order_tickets_branch_idx on public.order_tickets (branch_id, sent_at);
create index order_tickets_sent_by_idx on public.order_tickets (sent_by);

create table public.order_items (
  id uuid primary key default gen_random_uuid(),
  order_id uuid not null references public.orders (id) on delete cascade,
  ticket_id uuid references public.order_tickets (id) on delete cascade,
  branch_id uuid not null references public.branches (id) on delete cascade,
  product_id uuid references public.products (id) on delete set null,
  name text not null,
  -- Congelado al enviar: si el precio cambia después, la cuenta no cambia.
  unit_price numeric(12, 2) not null check (unit_price >= 0),
  qty integer not null check (qty between 1 and 999),
  note text check (char_length(note) <= 120),
  delivered_at timestamptz,
  void_requested_at timestamptz,
  void_requested_by uuid references public.profiles (id) on delete set null,
  voided_at timestamptz,
  voided_by uuid references public.profiles (id) on delete set null,
  void_reason text check (char_length(void_reason) <= 120),
  -- Anulado cuando ya se estaba preparando o estaba servido: es merma.
  waste boolean not null default false,
  created_at timestamptz not null default now()
);
create index order_items_order_idx on public.order_items (order_id);
create index order_items_ticket_idx on public.order_items (ticket_id);
create index order_items_branch_idx on public.order_items (branch_id);
create index order_items_product_idx on public.order_items (product_id);
create index order_items_void_requested_by_idx on public.order_items (void_requested_by);
create index order_items_voided_by_idx on public.order_items (voided_by);

create table public.order_tasks (
  id uuid primary key default gen_random_uuid(),
  item_id uuid not null references public.order_items (id) on delete cascade,
  branch_id uuid not null references public.branches (id) on delete cascade,
  station_id uuid not null references public.stations (id) on delete cascade,
  name text not null,
  qty integer not null check (qty >= 1),
  status text not null default 'pendiente' check (status in ('pendiente', 'preparando', 'listo')),
  ready_at timestamptz,
  created_at timestamptz not null default now()
);
create index order_tasks_item_idx on public.order_tasks (item_id);
create index order_tasks_station_idx on public.order_tasks (station_id, branch_id, created_at);
create index order_tasks_branch_idx on public.order_tasks (branch_id);

-- Bitácora de la cuenta: quién, cuándo y por qué.
create table public.order_events (
  id bigint generated always as identity primary key,
  order_id uuid not null references public.orders (id) on delete cascade,
  branch_id uuid not null references public.branches (id) on delete cascade,
  item_id uuid,
  type text not null,
  actor_id uuid default auth.uid() references public.profiles (id) on delete set null,
  data jsonb not null default '{}',
  created_at timestamptz not null default now()
);
create index order_events_order_idx on public.order_events (order_id, id);
create index order_events_branch_idx on public.order_events (branch_id);
create index order_events_actor_idx on public.order_events (actor_id);

-- Porciones del día: «hoy hay 30 pacú». Bajan al enviar la comanda; en cero, el plato sale agotado.
create table public.dish_portions (
  branch_id uuid not null references public.branches (id) on delete cascade,
  product_id uuid not null references public.products (id) on delete cascade,
  day date not null,
  total integer not null check (total between 0 and 9999),
  used integer not null default 0 check (used >= 0),
  primary key (branch_id, product_id, day)
);
create index dish_portions_product_idx on public.dish_portions (product_id);

alter table public.branches add column kitchen_alert_min smallint not null default 15 check (kitchen_alert_min between 1 and 120);
grant update (kitchen_alert_min) on public.branches to authenticated;
alter table public.businesses
  add column pay_qr_path text,
  add column public_menu boolean not null default false;
grant update (pay_qr_path, public_menu) on public.businesses to authenticated;
alter table public.sales add column cash_part numeric(12, 2) check (cash_part > 0);

-- RLS ----------------------------------------------------------------------------------------------------------------

do $$
declare
  t text;
begin
  foreach t in array array['dining_tables', 'stations', 'station_devices', 'order_tables', 'order_tickets', 'order_items',
                           'order_tasks', 'order_events', 'dish_portions'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('create policy "Exige la verificación en dos pasos" on public.%I as restrictive for all to authenticated
      using ((select private.mfa_ok())) with check ((select private.mfa_ok()))', t);
    execute format('revoke all on public.%I from anon, authenticated', t);
  end loop;
  foreach t in array array['order_tables', 'order_tickets', 'order_items', 'order_tasks', 'order_events', 'dish_portions'] loop
    execute format('create policy "Ver lo de tus sucursales" on public.%I for select to authenticated
      using ((select private.can_use_branch(branch_id)))', t);
    execute format('grant select on public.%I to authenticated', t);
  end loop;
end;
$$;

create policy "Ver las mesas de tus sucursales" on public.dining_tables for select to authenticated
  using ((select private.can_use_branch(branch_id)));
create policy "La dueña crea mesas" on public.dining_tables for insert to authenticated
  with check ((select private.is_owner(business_id)));
create policy "La dueña edita mesas" on public.dining_tables for update to authenticated
  using ((select private.is_owner(business_id))) with check ((select private.is_owner(business_id)));
create policy "La dueña borra mesas" on public.dining_tables for delete to authenticated
  using ((select private.is_owner(business_id)));
grant select, delete on public.dining_tables to authenticated;
grant insert (business_id, branch_id, name, sort), update (name, sort, active, public_token) on public.dining_tables to authenticated;

create policy "Ver las estaciones del negocio" on public.stations for select to authenticated
  using ((select private.is_member(business_id)));
create policy "La dueña crea estaciones" on public.stations for insert to authenticated
  with check ((select private.is_owner(business_id)));
create policy "La dueña edita estaciones" on public.stations for update to authenticated
  using ((select private.is_owner(business_id))) with check ((select private.is_owner(business_id)));
create policy "La dueña borra estaciones" on public.stations for delete to authenticated
  using ((select private.is_owner(business_id)));
grant select, delete on public.stations to authenticated;
grant insert (business_id, name, sort), update (name, sort) on public.stations to authenticated;

create policy "La dueña ve sus pantallas" on public.station_devices for select to authenticated
  using ((select private.owns_branch(branch_id)));
grant select (id, station_id, branch_id, created_at, last_seen_at, revoked_at, pair_expires_at) on public.station_devices to authenticated;

-- Las cuentas solo se escriben con las funciones: los encargos siguen como antes.
alter policy "Editar pedidos abiertos" on public.orders
  using ((select private.works_in_branch(branch_id)) and sale_id is null and kind = 'encargo')
  with check ((select private.works_in_branch(branch_id)) and sale_id is null and kind = 'encargo');
alter policy "Descartar pedidos abiertos" on public.orders
  using ((select private.works_in_branch(branch_id)) and sale_id is null and kind = 'encargo');

-- Mesas y estaciones son de los planes pagos (las cuentas sin mesa, de todos).
create function private.check_salon_plan() returns trigger
language plpgsql security definer set search_path = ''
as $$
begin
  if private.effective_plan(new.business_id) = 'Gratis' then
    raise exception 'Las mesas y las pantallas de cocina son de los planes Caja y Caja Fuerte.' using errcode = 'P0001';
  end if;
  return new;
end;
$$;
revoke execute on function private.check_salon_plan() from public, anon, authenticated;
create trigger dining_tables_check_plan before insert on public.dining_tables for each row execute function private.check_salon_plan();
create trigger stations_check_plan before insert on public.stations for each row execute function private.check_salon_plan();

create function private.keep_busy_table() returns trigger
language plpgsql security definer set search_path = ''
as $$
begin
  if (tg_op = 'DELETE' or not new.active) and private.table_tab(old.id) is not null
     -- Borrar la sucursal o el negocio sí se lleva la mesa (cascada).
     and pg_trigger_depth() = 1 then
    raise exception 'La mesa % tiene una cuenta abierta. Cóbrala o pásala a otra mesa primero.', old.name using errcode = 'P0001';
  end if;
  if tg_op = 'DELETE' then return old; end if;
  return new;
end;
$$;

-- Auxiliares ---------------------------------------------------------------------------------------------------------

-- La cuenta abierta que ocupa una mesa (como principal o adicional), o null.
create function private.table_tab(p_table uuid) returns uuid
language sql stable security definer set search_path = ''
as $$
  select o.id from public.orders o
  where o.status in ('abierta', 'por_cobrar')
    and (o.table_id = p_table or exists (select 1 from public.order_tables t where t.order_id = o.id and t.table_id = p_table))
  limit 1
$$;
revoke execute on function private.keep_busy_table(), private.table_tab(uuid) from public, anon, authenticated;
create trigger dining_tables_keep_busy before update of active or delete on public.dining_tables
  for each row execute function private.keep_busy_table();

-- El día de caja: el del turno abierto (un turno nocturno sigue pasada la medianoche) o hoy.
create function private.service_day(p_branch uuid) returns date
language sql stable security definer set search_path = ''
as $$
  select coalesce(
    (select c.business_date from public.shift_closes c where c.branch_id = p_branch and c.status = 'en-curso' limit 1),
    private.today())
$$;

create function private.require_branch(p_branch uuid) returns void
language plpgsql stable security definer set search_path = ''
as $$
begin
  if not private.mfa_ok() then
    raise exception 'Escribe el código de tu app de autenticación para seguir.' using errcode = '42501';
  end if;
  if p_branch is null or not private.can_use_branch(p_branch) then
    raise exception 'No tienes acceso a esa sucursal.' using errcode = '42501';
  end if;
end;
$$;

-- La cuenta abierta, bloqueada, con el acceso ya comprobado.
create function private.open_tab_row(p_order uuid) returns public.orders
language plpgsql security definer set search_path = ''
as $$
declare
  v_order public.orders;
begin
  select * into v_order from public.orders o where o.id = p_order and o.kind = 'cuenta' for update;
  if v_order.id is null then
    raise exception 'Esa cuenta ya no existe.' using errcode = 'P0001';
  end if;
  perform private.require_branch(v_order.branch_id);
  if v_order.status not in ('abierta', 'por_cobrar') then
    raise exception 'Esa cuenta ya está %.', case v_order.status when 'cobrada' then 'cobrada' else 'anulada' end using errcode = 'P0001';
  end if;
  return v_order;
end;
$$;

create function private.log_tab(p_order public.orders, p_type text, p_item uuid default null, p_data jsonb default '{}') returns void
language sql security definer set search_path = ''
as $$
  insert into public.order_events (order_id, branch_id, item_id, type, data)
  values (p_order.id, p_order.branch_id, p_item, p_type, p_data)
$$;

create function private.notify_branch(p_user uuid, p_kind public.notification_kind, p_branch uuid, p_data jsonb) returns void
language plpgsql security definer set search_path = ''
as $$
begin
  -- A quien lo hizo no se le avisa.
  if p_user is null or p_user = (select auth.uid()) then
    return;
  end if;
  perform private.notify(p_user, p_kind, br.business_id, null, p_data || jsonb_build_object('branch', br.name, 'branch_id', br.id))
  from public.branches br where br.id = p_branch;
end;
$$;

revoke execute on function private.service_day(uuid), private.require_branch(uuid), private.open_tab_row(uuid),
  private.log_tab(public.orders, text, uuid, jsonb), private.notify_branch(uuid, public.notification_kind, uuid, jsonb)
  from public, anon, authenticated;

-- Abrir, enviar, entregar ---------------------------------------------------------------------------------------------

-- Devuelve la cuenta de la mesa: si ya había una (otra persona llegó antes), esa.
create function private.open_tab(p_id uuid, p_branch uuid, p_table uuid, p_label text, p_guests integer) returns uuid
language plpgsql security definer set search_path = ''
as $$
declare
  v_table public.dining_tables;
  v_existing uuid;
  v_order public.orders;
begin
  perform private.require_branch(p_branch);
  if p_table is not null then
    select * into v_table from public.dining_tables t where t.id = p_table and t.branch_id = p_branch and t.active for update;
    if v_table.id is null then
      raise exception 'Esa mesa ya no existe.' using errcode = 'P0001';
    end if;
    if private.effective_plan(v_table.business_id) = 'Gratis' then
      raise exception 'Las mesas son de los planes Caja y Caja Fuerte. Abre la cuenta por nombre.' using errcode = 'P0001';
    end if;
    update public.dining_tables set called_at = null, call_kind = null where id = p_table;
    v_existing := private.table_tab(p_table);
    if v_existing is not null then
      return v_existing;
    end if;
  end if;
  if exists (select 1 from public.orders o where o.id = p_id and o.branch_id = p_branch) then
    return p_id;
  end if;
  insert into public.orders (id, branch_id, label, kind, status, table_id, guests, waiter_id, business_day)
  values (p_id, p_branch, left(coalesce(v_table.name, nullif(btrim(p_label), ''), 'Cuenta'), 40), 'cuenta', 'abierta',
          p_table, p_guests, (select auth.uid()), private.service_day(p_branch))
  returning * into v_order;
  perform private.log_tab(v_order, 'abierta');
  return p_id;
end;
$$;

-- p_items: [{ productId, qty, note?, price? }]. price solo para productos sin precio fijo.
create function private.send_ticket(p_ticket uuid, p_order uuid, p_items jsonb) returns void
language plpgsql security definer set search_path = ''
as $$
declare
  v_order public.orders;
  v_line record;
  v_product public.products;
  v_price numeric(12, 2);
  v_item uuid;
  v_tasks integer;
  v_part record;
  v_day date;
  v_left integer;
begin
  v_order := private.open_tab_row(p_order);
  if exists (select 1 from public.order_tickets t where t.id = p_ticket) then
    return;
  end if;
  if jsonb_typeof(p_items) <> 'array' or jsonb_array_length(p_items) not between 1 and 100 then
    raise exception 'La comanda no tiene platos' using errcode = 'P0001';
  end if;
  v_day := private.service_day(v_order.branch_id);

  insert into public.order_tickets (id, order_id, branch_id, number)
  values (p_ticket, p_order, v_order.branch_id,
          1 + (select count(*) from public.order_tickets t
               where t.branch_id = v_order.branch_id and (t.sent_at at time zone 'America/La_Paz')::date = private.today()));

  for v_line in
    select (x ->> 'productId')::uuid as product_id, (x ->> 'qty')::integer as qty,
           nullif(btrim(x ->> 'note'), '') as note, (x ->> 'price')::numeric(12, 2) as price
    from jsonb_array_elements(p_items) with ordinality as e(x, n)
    order by (x ->> 'productId')::uuid, n
  loop
    select p.* into v_product from public.products p where p.id = v_line.product_id;
    select coalesce(i.price, v_line.price) into v_price from public.inventory i
    where i.branch_id = v_order.branch_id and i.product_id = v_line.product_id;
    if not found then
      raise exception 'Un producto ya no se vende en esta sucursal. Quítalo y vuelve a enviar.' using errcode = 'P0001';
    end if;
    if coalesce(v_price, 0) <= 0 then
      raise exception 'Escribe el precio de «%»', v_product.name using errcode = 'P0001';
    end if;

    -- Porciones: las del plato y las de cada producto que incluye (combo).
    for v_part in
      select v_line.product_id as product_id, v_line.qty as qty
      union all
      select c.component_id, c.qty * v_line.qty from public.product_components c where c.combo_id = v_line.product_id
    loop
      update public.dish_portions d set used = used + v_part.qty
      where d.branch_id = v_order.branch_id and d.product_id = v_part.product_id and d.day = v_day
        and d.used + v_part.qty <= d.total;
      if not found then
        select greatest(d.total - d.used, 0) into v_left from public.dish_portions d
        where d.branch_id = v_order.branch_id and d.product_id = v_part.product_id and d.day = v_day;
        if found then
          if v_left = 0 then
            raise exception '«%» está agotado por hoy', (select name from public.products where id = v_part.product_id) using errcode = 'P0001';
          end if;
          raise exception 'Solo quedan % de «%»', v_left, (select name from public.products where id = v_part.product_id) using errcode = 'P0001';
        end if;
      end if;
    end loop;

    insert into public.order_items (order_id, ticket_id, branch_id, product_id, name, unit_price, qty, note)
    values (p_order, p_ticket, v_order.branch_id, v_line.product_id, v_product.name, v_price, v_line.qty, left(v_line.note, 120))
    returning id into v_item;

    -- Un combo se reparte: cada producto incluido va a su estación; si ninguno la tiene, va a la del combo.
    insert into public.order_tasks (item_id, branch_id, station_id, name, qty)
    select v_item, v_order.branch_id, p.station_id, p.name, c.qty * v_line.qty
    from public.product_components c join public.products p on p.id = c.component_id
    where c.combo_id = v_line.product_id and p.station_id is not null;
    get diagnostics v_tasks = row_count;
    if v_tasks = 0 and v_product.station_id is not null then
      insert into public.order_tasks (item_id, branch_id, station_id, name, qty)
      values (v_item, v_order.branch_id, v_product.station_id, v_product.name, v_line.qty);
      v_tasks := 1;
    end if;
    -- Sin estación (una gaseosa que sirve quien atiende): queda entregado al enviar.
    if v_tasks = 0 then
      update public.order_items set delivered_at = now() where id = v_item;
    end if;
  end loop;

  update public.orders set status = 'abierta', bill_requested_at = null, claims_paid_at = null where id = p_order;
  perform private.log_tab(v_order, 'comanda', null, jsonb_build_object('ticket', p_ticket));
end;
$$;

-- Marcar una tarea de cocina. Al quedar listas todas las de un plato, avisa a quien atiende.
create function private.apply_task_status(p_task uuid, p_status text) returns void
language plpgsql security definer set search_path = ''
as $$
declare
  v_task public.order_tasks;
  v_item public.order_items;
  v_order public.orders;
begin
  if p_status not in ('pendiente', 'preparando', 'listo') then
    raise exception 'Estado no válido' using errcode = 'P0001';
  end if;
  select * into v_task from public.order_tasks t where t.id = p_task for update;
  if v_task.id is null or v_task.status = p_status then
    return;
  end if;
  select * into v_item from public.order_items i where i.id = v_task.item_id;
  if v_item.voided_at is not null then
    raise exception 'Ese plato se anuló: no lo prepares.' using errcode = 'P0001';
  end if;
  update public.order_tasks set status = p_status, ready_at = case when p_status = 'listo' then now() end where id = p_task;
  if p_status = 'listo' and not exists (
    select 1 from public.order_tasks t where t.item_id = v_item.id and t.status <> 'listo'
  ) then
    select * into v_order from public.orders o where o.id = v_item.order_id;
    perform private.notify_branch(v_order.waiter_id, 'dish_ready', v_order.branch_id,
      jsonb_build_object('order_id', v_order.id, 'table', v_order.label, 'qty', v_item.qty, 'name', v_item.name));
  end if;
end;
$$;

create function private.set_task_status(p_task uuid, p_status text) returns void
language plpgsql security definer set search_path = ''
as $$
declare
  v_branch uuid;
begin
  select t.branch_id into v_branch from public.order_tasks t where t.id = p_task;
  perform private.require_branch(v_branch);
  if not private.owns_branch(v_branch) then
    raise exception 'La marca la pantalla de la estación (o quien administra el negocio).' using errcode = '42501';
  end if;
  perform private.apply_task_status(p_task, p_status);
end;
$$;

-- Entregar un plato, o todo lo que ya está listo (p_item null).
create function private.deliver_items(p_order uuid, p_item uuid) returns void
language plpgsql security definer set search_path = ''
as $$
declare
  v_branch uuid;
begin
  select o.branch_id into v_branch from public.orders o where o.id = p_order;
  perform private.require_branch(v_branch);
  update public.order_items i set delivered_at = now()
  where i.order_id = p_order and i.voided_at is null and i.delivered_at is null
    and (i.id = p_item or (p_item is null and not exists (
      select 1 from public.order_tasks t where t.item_id = i.id and t.status <> 'listo')));
end;
$$;

create function private.request_bill(p_order uuid) returns void
language plpgsql security definer set search_path = ''
as $$
declare
  v_order public.orders;
begin
  v_order := private.open_tab_row(p_order);
  update public.orders set status = 'por_cobrar', bill_requested_at = coalesce(bill_requested_at, now()) where id = p_order;
  update public.dining_tables set called_at = null, call_kind = null where id = v_order.table_id;
  if v_order.status = 'abierta' then
    perform private.log_tab(v_order, 'precuenta');
  end if;
end;
$$;

-- «Dice que ya pagó por QR»: la caja lo revisa y cobra.
create function private.claim_paid(p_order uuid) returns void
language plpgsql security definer set search_path = ''
as $$
declare
  v_order public.orders;
begin
  v_order := private.open_tab_row(p_order);
  update public.orders set status = 'por_cobrar', bill_requested_at = coalesce(bill_requested_at, now()), claims_paid_at = now()
  where id = p_order;
  perform private.log_tab(v_order, 'pago_avisado');
end;
$$;

-- Cobrar --------------------------------------------------------------------------------------------------------------

-- Al cobrar una cuenta, el precio de cada plato es el que se congeló, y el stock no bloquea: ya se sirvió.
create or replace function private.apply_sale_item() returns trigger
language plpgsql security definer set search_path = ''
as $$
declare
  v_sale public.sales;
  v_item public.inventory;
  v_part record;
  v_parts jsonb := '[]'::jsonb;
  v_promo record;
  v_tab boolean := coalesce(current_setting('caja.tab_charge', true), '') = 'on';
begin
  select * into v_sale from public.sales s where s.id = new.sale_id;
  select * into v_item from public.inventory i
  where i.branch_id = v_sale.branch_id and i.product_id = new.product_id
  for update;
  if not found then
    raise exception 'Este producto no se vende en esta sucursal' using errcode = 'P0001';
  end if;

  -- El precio fijo manda: quien vende no puede cambiarlo.
  if v_item.price is not null and not (v_tab and coalesce(new.unit_price, 0) > 0) then
    new.unit_price := v_item.price;
  elsif coalesce(new.unit_price, 0) <= 0 then
    raise exception 'Escribe el precio de «%»', (select p.name from public.products p where p.id = new.product_id) using errcode = 'P0001';
  end if;

  -- El descuento lo pone siempre la base, nunca quien vende. El día es el de la venta (un turno nocturno pasa la
  -- medianoche; una venta sin conexión trae su hora).
  select * into v_promo from private.promo_discount(v_item.business_id, v_sale.branch_id, new.product_id,
    (v_sale.occurred_at at time zone 'America/La_Paz')::date, new.qty, new.unit_price);
  new.discount := coalesce(v_promo.discount, 0);
  new.promotion_id := v_promo.promotion_id;

  -- En orden de producto, como register_sale, para bloquear el inventario siempre en el mismo orden.
  for v_part in
    select pc.component_id, pc.qty, p.name from public.product_components pc
    join public.products p on p.id = pc.component_id
    where pc.combo_id = new.product_id
    order by pc.component_id
  loop
    perform private.take_stock(v_sale.branch_id, v_part.component_id, new.qty * v_part.qty, v_part.name);
    v_parts := v_parts || jsonb_build_object('product_id', v_part.component_id, 'qty', new.qty * v_part.qty);
  end loop;
  if jsonb_array_length(v_parts) > 0 then
    new.components := v_parts;
    return new;
  end if;

  perform private.take_stock(v_sale.branch_id, new.product_id, new.qty, null);
  return new;
end;
$$;

create or replace function private.take_stock(p_branch uuid, p_product uuid, p_qty integer, p_part text) returns void
language plpgsql security definer set search_path = ''
as $$
declare
  v_item public.inventory;
  v_qty integer := p_qty;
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
  if v_item.stock < v_qty then
    if coalesce(current_setting('caja.tab_charge', true), '') = 'on' then
      -- shortcut: se descuenta lo que hay; anular esa venta devolvería la cantidad pedida completa. Pasa solo si el
      -- stock anotado ya estaba mal (el plato se sirvió); se corrige con un ajuste en Inventario.
      v_qty := v_item.stock;
    elsif p_part is null then
      raise exception 'No hay stock suficiente (quedan %)', v_item.stock using errcode = 'P0001';
    else
      raise exception 'No hay stock de «%» para el combo (quedan %)', p_part, v_item.stock using errcode = 'P0001';
    end if;
  end if;
  update public.inventory set stock = stock - v_qty
  where branch_id = p_branch and product_id = p_product;

  if v_item.stock > v_item.min_stock and v_item.stock - v_qty <= v_item.min_stock then
    perform private.notify(
      (select b.owner_id from public.businesses b where b.id = v_item.business_id),
      'low_stock', v_item.business_id, null, jsonb_build_object(
        'product', (select p.name from public.products p where p.id = p_product),
        'branch', (select br.name from public.branches br where br.id = p_branch),
        'stock', v_item.stock - v_qty,
        'minStock', v_item.min_stock
      ));
  end if;
end;
$$;

-- Las ventas de mostrador también gastan las porciones del día (las de una cuenta ya se descontaron al enviar).
create function private.use_portions_on_sale() returns trigger
language plpgsql security definer set search_path = ''
as $$
begin
  if coalesce(current_setting('caja.tab_charge', true), '') <> 'on' then
    update public.dish_portions d set used = least(d.total, d.used + x.qty)
    from public.sales s,
      (select new.product_id as product_id, new.qty as qty
       union all
       select c.product_id, c.qty from jsonb_to_recordset(coalesce(new.components, '[]')) as c(product_id uuid, qty integer)) x
    where s.id = new.sale_id and d.branch_id = s.branch_id and d.day = s.business_date and d.product_id = x.product_id;
  end if;
  return null;
end;
$$;
revoke execute on function private.use_portions_on_sale() from public, anon, authenticated;
create trigger sale_items_use_portions after insert on public.sale_items
  for each row execute function private.use_portions_on_sale();

-- p_cash_part: con QR o transferencia, lo que además se pagó en efectivo (pago combinado).
create function private.charge_tab(p_order uuid, p_sale uuid, p_shift uuid, p_payment public.payment_method,
  p_cash_part numeric, p_invoice jsonb) returns uuid
language plpgsql security definer set search_path = ''
as $$
declare
  v_order public.orders;
  v_items jsonb;
  v_total numeric;
begin
  select * into v_order from public.orders o where o.id = p_order and o.kind = 'cuenta' for update;
  if v_order.id is null then
    raise exception 'Esa cuenta ya no existe.' using errcode = 'P0001';
  end if;
  perform private.require_branch(v_order.branch_id);
  if v_order.sale_id = p_sale then
    return p_sale;
  end if;
  v_order := private.open_tab_row(p_order);
  if exists (select 1 from public.order_items i where i.order_id = p_order and i.voided_at is null and i.product_id is null) then
    raise exception 'Un plato de la cuenta ya no está en el catálogo. Anúlalo antes de cobrar.' using errcode = 'P0001';
  end if;
  select jsonb_agg(jsonb_build_object('productId', g.product_id, 'qty', g.qty, 'price', g.unit_price)) into v_items
  from (
    select i.product_id, i.unit_price, sum(i.qty)::integer as qty from public.order_items i
    where i.order_id = p_order and i.voided_at is null
    group by i.product_id, i.unit_price
  ) g;
  if v_items is null then
    raise exception 'La cuenta no tiene platos. Anúlala en vez de cobrarla.' using errcode = 'P0001';
  end if;

  perform set_config('caja.tab_charge', 'on', true);
  perform private.register_sale(p_sale, v_order.branch_id, p_shift, p_payment, v_items, null, p_invoice);
  perform set_config('caja.tab_charge', 'off', true);

  if p_cash_part is not null and p_payment <> 'efectivo' then
    select sum(i.qty * i.unit_price - i.discount) into v_total from public.sale_items i where i.sale_id = p_sale;
    if p_cash_part <= 0 or p_cash_part >= v_total then
      raise exception 'La parte en efectivo tiene que ser menor que el total.' using errcode = 'P0001';
    end if;
    update public.sales set cash_part = round(p_cash_part, 2) where id = p_sale;
  end if;

  update public.orders set status = 'cobrada', sale_id = p_sale, closed_at = now() where id = p_order;
  update public.order_items set void_requested_at = null, void_requested_by = null where order_id = p_order;
  perform private.log_tab(v_order, 'cobrada', null, jsonb_build_object('sale', p_sale));
  return p_sale;
end;
$$;

-- El cuadre cuenta la parte en efectivo de un pago combinado. Mismo cálculo que shiftCash() en src/data/cash.ts.
create or replace view public.sale_totals with (security_invoker = true) as
 select s.id as sale_id, s.branch_id, s.shift_id, s.business_date, s.occurred_at, s.recorded_by,
    sum(i.qty::numeric * i.unit_price - i.discount) as total,
    sum(i.qty)::integer as items,
    s.payment_method, s.voided_at, s.receipt_path, s.cash_part
   from public.sales s join public.sale_items i on i.sale_id = s.id
  group by s.id;

do $$
declare
  v_def text := pg_get_functiondef('private.on_shift_closed_notify()'::regprocedure);
  v_old text := 'select sum(t.total) from public.sale_totals t';
  v_filter text := 'and t.payment_method = ''efectivo'' and t.voided_at is null';
begin
  if position(v_old in v_def) = 0 or position(v_filter in v_def) = 0 then
    raise exception 'on_shift_closed_notify cambió: revisa la parte en efectivo';
  end if;
  execute replace(replace(v_def, v_old, 'select sum(case when t.payment_method = ''efectivo'' then t.total else coalesce(t.cash_part, 0) end) from public.sale_totals t'),
    v_filter, 'and t.voided_at is null');
end;
$$;

-- Anular, mover, juntar ----------------------------------------------------------------------------------------------

create function private.request_void(p_item uuid, p_reason text) returns void
language plpgsql security definer set search_path = ''
as $$
declare
  v_item public.order_items;
  v_order public.orders;
  v_data jsonb;
begin
  select * into v_item from public.order_items i where i.id = p_item;
  v_order := private.open_tab_row(v_item.order_id);
  if v_item.voided_at is not null then
    return;
  end if;
  if nullif(btrim(p_reason), '') is null then
    raise exception 'Elige el motivo' using errcode = 'P0001';
  end if;
  update public.order_items set void_requested_at = now(), void_requested_by = (select auth.uid()), void_reason = left(btrim(p_reason), 120)
  where id = p_item;
  perform private.log_tab(v_order, 'anulacion_pedida', p_item, jsonb_build_object('reason', p_reason, 'name', v_item.name));
  v_data := jsonb_build_object('order_id', v_order.id, 'table', v_order.label, 'qty', v_item.qty, 'name', v_item.name,
                               'reason', p_reason, 'person', private.full_name((select auth.uid())));
  perform private.notify_branch(b.owner_id, 'void_request', v_order.branch_id, v_data)
  from public.branches br join public.businesses b on b.id = br.business_id where br.id = v_order.branch_id;
  perform private.notify_branch(c.opened_by, 'void_request', v_order.branch_id, v_data)
  from public.shift_closes c join public.branches br on br.id = c.branch_id join public.businesses b on b.id = br.business_id
  where c.branch_id = v_order.branch_id and c.status = 'en-curso' and c.opened_by is distinct from b.owner_id;
end;
$$;

-- Anula p_qty unidades de un plato (null: todas). Lo que ya se preparaba es merma; lo demás devuelve sus porciones.
create function private.void_units(p_item public.order_items, p_qty integer, p_reason text) returns void
language plpgsql security definer set search_path = ''
as $$
declare
  v_qty integer := least(coalesce(p_qty, p_item.qty), p_item.qty);
  v_waste boolean;
  v_target uuid := p_item.id;
  v_day date;
  v_part record;
begin
  if v_qty < 1 then
    raise exception 'La cantidad a anular tiene que ser 1 o más' using errcode = 'P0001';
  end if;
  v_waste := exists (select 1 from public.order_tasks t where t.item_id = p_item.id and t.status <> 'pendiente')
    or p_item.delivered_at is not null;

  if v_qty < p_item.qty then
    insert into public.order_items (order_id, ticket_id, branch_id, product_id, name, unit_price, qty, note, delivered_at, created_at)
    values (p_item.order_id, p_item.ticket_id, p_item.branch_id, p_item.product_id, p_item.name, p_item.unit_price, v_qty,
            p_item.note, p_item.delivered_at, p_item.created_at)
    returning id into v_target;
    insert into public.order_tasks (item_id, branch_id, station_id, name, qty, status, ready_at, created_at)
    select v_target, t.branch_id, t.station_id, t.name, greatest(t.qty / p_item.qty * v_qty, 1), t.status, t.ready_at, t.created_at
    from public.order_tasks t where t.item_id = p_item.id;
    update public.order_tasks set qty = greatest(qty / p_item.qty * (p_item.qty - v_qty), 1) where item_id = p_item.id;
    update public.order_items set qty = p_item.qty - v_qty, void_requested_at = null, void_requested_by = null, void_reason = null
    where id = p_item.id;
  end if;

  update public.order_items
  set voided_at = now(), voided_by = (select auth.uid()), void_reason = left(btrim(p_reason), 120), waste = v_waste,
      void_requested_at = null
  where id = v_target;

  if not v_waste then
    select business_day into v_day from public.orders where id = p_item.order_id;
    for v_part in
      select p_item.product_id as product_id, v_qty as qty
      union all
      select c.component_id, c.qty * v_qty from public.product_components c where c.combo_id = p_item.product_id
    loop
      update public.dish_portions d set used = greatest(d.used - v_part.qty, 0)
      where d.branch_id = p_item.branch_id and d.product_id = v_part.product_id and d.day = v_day;
    end loop;
  end if;
end;
$$;
revoke execute on function private.void_units(public.order_items, integer, text) from public, anon, authenticated;

create function private.void_item(p_item uuid, p_qty integer, p_reason text) returns void
language plpgsql security definer set search_path = ''
as $$
declare
  v_item public.order_items;
  v_order public.orders;
begin
  select * into v_item from public.order_items i where i.id = p_item;
  v_order := private.open_tab_row(v_item.order_id);
  if not private.sees_cash(v_order.branch_id) then
    raise exception 'La anulación la aprueba la caja o quien administra el negocio.' using errcode = '42501';
  end if;
  select * into v_item from public.order_items i where i.id = p_item for update;
  if v_item.voided_at is not null then
    return;
  end if;
  if nullif(btrim(coalesce(p_reason, v_item.void_reason)), '') is null then
    raise exception 'Elige el motivo' using errcode = 'P0001';
  end if;
  perform private.void_units(v_item, p_qty, coalesce(nullif(btrim(p_reason), ''), v_item.void_reason));
  perform private.log_tab(v_order, 'anulado', p_item, jsonb_build_object(
    'name', v_item.name, 'qty', coalesce(p_qty, v_item.qty), 'reason', coalesce(nullif(btrim(p_reason), ''), v_item.void_reason),
    'asked_by', v_item.void_requested_by));
end;
$$;

create function private.reject_void(p_item uuid) returns void
language plpgsql security definer set search_path = ''
as $$
declare
  v_item public.order_items;
  v_order public.orders;
begin
  select * into v_item from public.order_items i where i.id = p_item;
  v_order := private.open_tab_row(v_item.order_id);
  if not private.sees_cash(v_order.branch_id) then
    raise exception 'La anulación la decide la caja o quien administra el negocio.' using errcode = '42501';
  end if;
  update public.order_items set void_requested_at = null, void_requested_by = null, void_reason = null
  where id = p_item and voided_at is null;
  perform private.log_tab(v_order, 'anulacion_rechazada', p_item, jsonb_build_object('name', v_item.name));
end;
$$;

-- Anular la cuenta entera: la caja o la dueña, con motivo. Una cuenta sin platos la cierra cualquiera.
create function private.void_tab(p_order uuid, p_reason text) returns void
language plpgsql security definer set search_path = ''
as $$
declare
  v_order public.orders;
  v_item public.order_items;
  v_empty boolean;
begin
  v_order := private.open_tab_row(p_order);
  v_empty := not exists (select 1 from public.order_items i where i.order_id = p_order and i.voided_at is null);
  if not v_empty then
    if not private.sees_cash(v_order.branch_id) then
      raise exception 'La cuenta la anula la caja o quien administra el negocio.' using errcode = '42501';
    end if;
    if nullif(btrim(p_reason), '') is null then
      raise exception 'Elige el motivo' using errcode = 'P0001';
    end if;
  end if;
  for v_item in select * from public.order_items i where i.order_id = p_order and i.voided_at is null loop
    perform private.void_units(v_item, null, p_reason);
  end loop;
  update public.orders set status = 'anulada', closed_at = now(), void_reason = left(coalesce(nullif(btrim(p_reason), ''), 'Sin consumo'), 120)
  where id = p_order;
  delete from public.order_tables where order_id = p_order;
  perform private.log_tab(v_order, 'cuenta_anulada', null, jsonb_build_object('reason', p_reason));
end;
$$;

create function private.free_table(p_table uuid, p_branch uuid) returns public.dining_tables
language plpgsql security definer set search_path = ''
as $$
declare
  v_table public.dining_tables;
begin
  select * into v_table from public.dining_tables t where t.id = p_table and t.branch_id = p_branch and t.active for update;
  if v_table.id is null then
    raise exception 'Esa mesa ya no existe.' using errcode = 'P0001';
  end if;
  if private.table_tab(p_table) is not null then
    raise exception 'La mesa % está ocupada.', v_table.name using errcode = 'P0001';
  end if;
  return v_table;
end;
$$;
revoke execute on function private.free_table(uuid, uuid) from public, anon, authenticated;

create function private.move_tab(p_order uuid, p_table uuid) returns void
language plpgsql security definer set search_path = ''
as $$
declare
  v_order public.orders;
  v_table public.dining_tables;
begin
  v_order := private.open_tab_row(p_order);
  v_table := private.free_table(p_table, v_order.branch_id);
  delete from public.order_tables where order_id = p_order;
  update public.orders set table_id = p_table, label = left(v_table.name, 40) where id = p_order;
  perform private.log_tab(v_order, 'movida', null, jsonb_build_object('from', v_order.label, 'to', v_table.name));
end;
$$;

-- Ocupa otra mesa con la misma cuenta (un grupo que junta mesas).
create function private.add_tab_table(p_order uuid, p_table uuid) returns void
language plpgsql security definer set search_path = ''
as $$
declare
  v_order public.orders;
  v_table public.dining_tables;
begin
  v_order := private.open_tab_row(p_order);
  v_table := private.free_table(p_table, v_order.branch_id);
  insert into public.order_tables (order_id, table_id, branch_id) values (p_order, p_table, v_order.branch_id);
  perform private.log_tab(v_order, 'mesa_sumada', null, jsonb_build_object('table', v_table.name));
end;
$$;

-- Junta p_from en p_into: los platos pasan, las mesas quedan juntas y p_from se cierra sin merma.
create function private.merge_tabs(p_from uuid, p_into uuid) returns void
language plpgsql security definer set search_path = ''
as $$
declare
  v_from public.orders;
  v_into public.orders;
begin
  if p_from = p_into then
    raise exception 'Elige otra cuenta' using errcode = 'P0001';
  end if;
  -- Bloquear siempre en el mismo orden.
  perform 1 from public.orders o where o.id in (p_from, p_into) order by o.id for update;
  v_from := private.open_tab_row(p_from);
  v_into := private.open_tab_row(p_into);
  if v_from.branch_id <> v_into.branch_id then
    raise exception 'Las cuentas son de sucursales distintas' using errcode = 'P0001';
  end if;
  update public.order_items set order_id = p_into where order_id = p_from;
  update public.order_tickets set order_id = p_into where order_id = p_from;
  update public.orders set status = 'anulada', closed_at = now(), void_reason = left('Unida a la cuenta ' || v_into.label, 120)
  where id = p_from;
  insert into public.order_tables (order_id, table_id, branch_id)
  select p_into, x.table_id, v_into.branch_id from (
    select v_from.table_id as table_id where v_from.table_id is not null
    union select t.table_id from public.order_tables t where t.order_id = p_from
  ) x where x.table_id is distinct from v_into.table_id
  on conflict do nothing;
  delete from public.order_tables where order_id = p_from;
  update public.orders set status = 'abierta', bill_requested_at = null where id = p_into;
  perform private.log_tab(v_into, 'juntada', null, jsonb_build_object('from', v_from.label));
  perform private.log_tab(v_from, 'cuenta_anulada', null, jsonb_build_object('reason', 'Unida a la cuenta ' || v_into.label));
end;
$$;

-- Pasa las cuentas abiertas de una persona a otra (fin de turno). Con p_order, solo esa.
create function private.reassign_tabs(p_branch uuid, p_from uuid, p_to uuid, p_order uuid) returns integer
language plpgsql security definer set search_path = ''
as $$
declare
  v_count integer;
begin
  perform private.require_branch(p_branch);
  if p_from is distinct from (select auth.uid()) and p_to is distinct from (select auth.uid()) and not private.sees_cash(p_branch) then
    raise exception 'Solo puedes pasar tus cuentas o tomar las de otra persona.' using errcode = '42501';
  end if;
  if not exists (
    select 1 from public.employees e where e.branch_id = p_branch and e.person_id = p_to and e.status = 'activo'
    union all
    select 1 from public.branches br join public.businesses b on b.id = br.business_id where br.id = p_branch and b.owner_id = p_to
  ) then
    raise exception 'Esa persona no trabaja en esta sucursal.' using errcode = 'P0001';
  end if;
  update public.orders set waiter_id = p_to
  where branch_id = p_branch and kind = 'cuenta' and status in ('abierta', 'por_cobrar')
    and (id = p_order or (p_order is null and waiter_id is not distinct from p_from));
  get diagnostics v_count = row_count;
  return v_count;
end;
$$;

-- El último turno del día no se cierra con cuentas abiertas.
create function private.close_needs_tabs_settled() returns trigger
language plpgsql security definer set search_path = ''
as $$
declare
  v_count integer;
begin
  if not (new.status = 'cerrado' and old.status = 'en-curso') then
    return new;
  end if;
  select count(*) into v_count from public.orders o
  where o.branch_id = new.branch_id and o.kind = 'cuenta' and o.status in ('abierta', 'por_cobrar')
    and exists (select 1 from public.order_items i where i.order_id = o.id and i.voided_at is null);
  if v_count = 0 then
    return new;
  end if;
  if exists (
    select 1 from public.shifts cur
    join public.shifts s on s.branch_id = cur.branch_id and s.id <> cur.id and s.start_time > cur.start_time
    where cur.id = old.shift_id and s.archived_at is null
      and (s.weekdays is null or extract(isodow from old.business_date)::integer = any (s.weekdays))
      and not exists (select 1 from public.shift_closes c where c.shift_id = s.id and c.business_date = old.business_date)
  ) then
    return new;
  end if;
  raise exception 'Es el último turno del día y quedan % cuentas abiertas. Cóbralas o anúlalas en Mesas antes de cerrar.', v_count
    using errcode = 'P0001';
end;
$$;
revoke execute on function private.close_needs_tabs_settled() from public, anon, authenticated;
create trigger shift_closes_need_tabs_settled before update on public.shift_closes
  for each row execute function private.close_needs_tabs_settled();

-- Porciones y sugerencia ---------------------------------------------------------------------------------------------

create function private.write_portions(p_branch uuid, p_product uuid, p_total integer) returns void
language plpgsql security definer set search_path = ''
as $$
declare
  v_day date := private.service_day(p_branch);
begin
  if private.effective_plan((select business_id from public.branches where id = p_branch)) = 'Gratis' then
    raise exception 'Las porciones del día son de los planes Caja y Caja Fuerte.' using errcode = 'P0001';
  end if;
  if not exists (select 1 from public.inventory i where i.branch_id = p_branch and i.product_id = p_product) then
    raise exception 'Ese producto no se vende en esta sucursal' using errcode = 'P0001';
  end if;
  -- null: sin control por porciones.
  if p_total is null then
    delete from public.dish_portions where branch_id = p_branch and product_id = p_product and day = v_day;
    return;
  end if;
  insert into public.dish_portions (branch_id, product_id, day, total) values (p_branch, p_product, v_day, p_total)
  on conflict (branch_id, product_id, day) do update set total = excluded.total;
end;
$$;

create function private.set_portions(p_branch uuid, p_product uuid, p_total integer) returns void
language plpgsql security definer set search_path = ''
as $$
begin
  perform private.require_branch(p_branch);
  if not private.sees_cash(p_branch) then
    raise exception 'Las porciones las anotan la caja, la cocina o quien administra el negocio.' using errcode = '42501';
  end if;
  perform private.write_portions(p_branch, p_product, p_total);
end;
$$;

-- Lo que se suele vender ese día de la semana: promedio de las últimas 4 semanas con ventas.
create function private.usual_portions(p_branch uuid, p_day date) returns table (product_id uuid, qty integer)
language sql stable security definer set search_path = ''
as $$
  with sold as (
    select s.business_date, x.product_id, x.qty
    from public.sales s
    join public.sale_items i on i.sale_id = s.id
    cross join lateral (
      select i.product_id, i.qty
      union all
      select c.product_id, c.qty from jsonb_to_recordset(coalesce(i.components, '[]')) as c(product_id uuid, qty integer)
    ) x
    where s.branch_id = p_branch and s.voided_at is null
      and s.business_date >= p_day - 28 and s.business_date < p_day
      and extract(isodow from s.business_date) = extract(isodow from p_day)
  )
  select sold.product_id, ceil(sum(sold.qty)::numeric / (select count(distinct business_date) from sold))::integer
  from sold group by sold.product_id
$$;
revoke execute on function private.service_day(uuid), private.write_portions(uuid, uuid, integer), private.usual_portions(uuid, date)
  from public, anon, authenticated;

create function private.suggested_portions(p_branch uuid) returns table (product_id uuid, qty integer)
language plpgsql stable security definer set search_path = ''
as $$
begin
  perform private.require_branch(p_branch);
  if not private.sees_cash(p_branch) then
    return;
  end if;
  return query select * from private.usual_portions(p_branch, private.service_day(p_branch));
end;
$$;

-- Envoltorios públicos ------------------------------------------------------------------------------------------------

create function public.open_tab(p_id uuid, p_branch uuid, p_table uuid default null, p_label text default null, p_guests integer default null)
returns uuid language sql security invoker set search_path = ''
as $$ select private.open_tab(p_id, p_branch, p_table, p_label, p_guests) $$;
create function public.send_ticket(p_ticket uuid, p_order uuid, p_items jsonb) returns void
language sql security invoker set search_path = '' as $$ select private.send_ticket(p_ticket, p_order, p_items) $$;
create function public.set_task_status(p_task uuid, p_status text) returns void
language sql security invoker set search_path = '' as $$ select private.set_task_status(p_task, p_status) $$;
create function public.deliver_items(p_order uuid, p_item uuid default null) returns void
language sql security invoker set search_path = '' as $$ select private.deliver_items(p_order, p_item) $$;
create function public.request_bill(p_order uuid) returns void
language sql security invoker set search_path = '' as $$ select private.request_bill(p_order) $$;
create function public.claim_paid(p_order uuid) returns void
language sql security invoker set search_path = '' as $$ select private.claim_paid(p_order) $$;
create function public.charge_tab(p_order uuid, p_sale uuid, p_shift uuid, p_payment public.payment_method,
  p_cash_part numeric default null, p_invoice jsonb default null)
returns uuid language sql security invoker set search_path = ''
as $$ select private.charge_tab(p_order, p_sale, p_shift, p_payment, p_cash_part, p_invoice) $$;
create function public.request_void(p_item uuid, p_reason text) returns void
language sql security invoker set search_path = '' as $$ select private.request_void(p_item, p_reason) $$;
create function public.void_item(p_item uuid, p_qty integer default null, p_reason text default null) returns void
language sql security invoker set search_path = '' as $$ select private.void_item(p_item, p_qty, p_reason) $$;
create function public.reject_void(p_item uuid) returns void
language sql security invoker set search_path = '' as $$ select private.reject_void(p_item) $$;
create function public.void_tab(p_order uuid, p_reason text default null) returns void
language sql security invoker set search_path = '' as $$ select private.void_tab(p_order, p_reason) $$;
create function public.move_tab(p_order uuid, p_table uuid) returns void
language sql security invoker set search_path = '' as $$ select private.move_tab(p_order, p_table) $$;
create function public.add_tab_table(p_order uuid, p_table uuid) returns void
language sql security invoker set search_path = '' as $$ select private.add_tab_table(p_order, p_table) $$;
create function public.merge_tabs(p_from uuid, p_into uuid) returns void
language sql security invoker set search_path = '' as $$ select private.merge_tabs(p_from, p_into) $$;
create function public.reassign_tabs(p_branch uuid, p_from uuid, p_to uuid, p_order uuid default null) returns integer
language sql security invoker set search_path = '' as $$ select private.reassign_tabs(p_branch, p_from, p_to, p_order) $$;
create function public.set_portions(p_branch uuid, p_product uuid, p_total integer) returns void
language sql security invoker set search_path = '' as $$ select private.set_portions(p_branch, p_product, p_total) $$;
create function public.suggested_portions(p_branch uuid) returns table (product_id uuid, qty integer)
language sql security invoker set search_path = '' as $$ select * from private.suggested_portions(p_branch) $$;

do $$
declare
  f record;
begin
  for f in
    select p.oid::regprocedure as sig from pg_proc p join pg_namespace n on n.oid = p.pronamespace
    where n.nspname in ('public', 'private') and p.proname in (
      'open_tab', 'send_ticket', 'set_task_status', 'deliver_items', 'request_bill', 'claim_paid', 'charge_tab',
      'request_void', 'void_item', 'reject_void', 'void_tab', 'move_tab', 'add_tab_table', 'merge_tabs', 'reassign_tabs',
      'set_portions', 'suggested_portions')
  loop
    execute format('revoke execute on function %s from public, anon', f.sig);
    execute format('grant execute on function %s to authenticated', f.sig);
  end loop;
  execute 'revoke execute on function private.apply_task_status(uuid, text) from public, anon, authenticated';
end;
$$;

-- Pantallas de estación ------------------------------------------------------------------------------------------------

-- La dueña genera un código de un solo uso (10 minutos) para vincular una pantalla.
create function private.create_station_code(p_station uuid, p_branch uuid) returns text
language plpgsql security definer set search_path = ''
as $$
declare
  v_code text := upper(substr(replace(gen_random_uuid()::text, '-', ''), 1, 10));
begin
  perform private.require_branch(p_branch);
  if not private.owns_branch(p_branch) or not exists (
    select 1 from public.stations s join public.branches br on br.business_id = s.business_id
    where s.id = p_station and br.id = p_branch
  ) then
    raise exception 'Solo quien administra el negocio vincula pantallas.' using errcode = '42501';
  end if;
  if private.effective_plan((select business_id from public.branches where id = p_branch)) = 'Gratis' then
    raise exception 'Las pantallas de cocina son de los planes Caja y Caja Fuerte.' using errcode = 'P0001';
  end if;
  delete from public.station_devices where token_hash is null and (pair_expires_at < now() or (station_id = p_station and branch_id = p_branch));
  insert into public.station_devices (station_id, branch_id, pair_code, pair_expires_at)
  values (p_station, p_branch, v_code, now() + interval '10 minutes');
  return v_code;
end;
$$;

create function private.revoke_station_device(p_device uuid) returns void
language plpgsql security definer set search_path = ''
as $$
begin
  if not private.mfa_ok() then
    raise exception 'Escribe el código de tu app de autenticación para seguir.' using errcode = '42501';
  end if;
  update public.station_devices d set revoked_at = now() where d.id = p_device and private.owns_branch(d.branch_id);
end;
$$;

create function public.create_station_code(p_station uuid, p_branch uuid) returns text
language sql security invoker set search_path = '' as $$ select private.create_station_code(p_station, p_branch) $$;
create function public.revoke_station_device(p_device uuid) returns void
language sql security invoker set search_path = '' as $$ select private.revoke_station_device(p_device) $$;
revoke execute on function private.create_station_code(uuid, uuid), public.create_station_code(uuid, uuid),
  private.revoke_station_device(uuid), public.revoke_station_device(uuid) from public, anon;
grant execute on function private.create_station_code(uuid, uuid), public.create_station_code(uuid, uuid),
  private.revoke_station_device(uuid), public.revoke_station_device(uuid) to authenticated;

-- Lo que sigue lo usa quien NO tiene sesión (la pantalla de la estación y el QR de la mesa). Cada función recibe un
-- token imposible de adivinar y devuelve solo lo de esa estación o esa mesa.

create function private.device_by_token(p_token text) returns public.station_devices
language sql stable security definer set search_path = ''
as $$
  select d.* from public.station_devices d
  join public.branches br on br.id = d.branch_id
  where d.token_hash = encode(sha256(convert_to(p_token, 'utf8')), 'hex') and d.revoked_at is null
    and private.effective_plan(br.business_id) <> 'Gratis'
$$;
revoke execute on function private.device_by_token(text) from public, anon, authenticated;

create function public.pair_station(p_code text, p_token text) returns boolean
language plpgsql security definer set search_path = ''
as $$
begin
  if char_length(coalesce(p_token, '')) < 32 then
    return false;
  end if;
  update public.station_devices
  set token_hash = encode(sha256(convert_to(p_token, 'utf8')), 'hex'), pair_code = null, pair_expires_at = null, last_seen_at = now()
  where pair_code = upper(btrim(p_code)) and pair_expires_at > now() and revoked_at is null;
  return found;
end;
$$;

create function public.station_board(p_token text) returns jsonb
language plpgsql security definer set search_path = ''
as $$
declare
  v_device public.station_devices := private.device_by_token(p_token);
  v_day date;
begin
  if v_device.id is null then
    return null;
  end if;
  update public.station_devices set last_seen_at = now() where id = v_device.id;
  v_day := private.service_day(v_device.branch_id);
  return (
    select jsonb_build_object(
      'station', s.name,
      'channel', s.channel_key,
      'branch', br.name,
      'business', b.name,
      'color', b.color,
      'alertMin', br.kitchen_alert_min,
      'tasks', coalesce((
        select jsonb_agg(jsonb_build_object(
          'id', t.id, 'ticket', i.ticket_id, 'number', k.number, 'sentAt', k.sent_at, 'table', o.label,
          'waiter', (select p.first_name from public.profiles p where p.id = o.waiter_id),
          'qty', t.qty, 'name', t.name, 'note', i.note, 'status', t.status, 'voided', i.voided_at is not null
        ) order by k.sent_at, i.created_at, t.name)
        from public.order_tasks t
        join public.order_items i on i.id = t.item_id
        join public.order_tickets k on k.id = i.ticket_id
        join public.orders o on o.id = i.order_id
        where t.station_id = v_device.station_id and t.branch_id = v_device.branch_id
          and t.created_at > now() - interval '18 hours'
          and (
            (i.voided_at is null and (t.status <> 'listo' or t.ready_at > now() - interval '2 minutes'))
            or i.voided_at > now() - interval '30 seconds'
          )
      ), '[]'),
      'portions', coalesce((
        select jsonb_agg(jsonb_build_object(
          'id', p.id, 'name', p.name, 'total', d.total, 'used', d.used, 'usual', u.qty
        ) order by p.name)
        from public.products p
        join public.inventory inv on inv.product_id = p.id and inv.branch_id = v_device.branch_id
        left join public.dish_portions d on d.product_id = p.id and d.branch_id = v_device.branch_id and d.day = v_day
        left join private.usual_portions(v_device.branch_id, v_day) u on u.product_id = p.id
        where p.station_id = v_device.station_id
      ), '[]')
    )
    from public.stations s
    join public.branches br on br.id = v_device.branch_id
    join public.businesses b on b.id = br.business_id
    where s.id = v_device.station_id
  );
end;
$$;

create function public.station_set_status(p_token text, p_task uuid, p_status text) returns void
language plpgsql security definer set search_path = ''
as $$
declare
  v_device public.station_devices := private.device_by_token(p_token);
begin
  if v_device.id is null or not exists (
    select 1 from public.order_tasks t where t.id = p_task and t.station_id = v_device.station_id and t.branch_id = v_device.branch_id
  ) then
    raise exception 'Esta pantalla ya no está vinculada.' using errcode = '42501';
  end if;
  perform private.apply_task_status(p_task, p_status);
end;
$$;

create function public.station_set_portions(p_token text, p_product uuid, p_total integer) returns void
language plpgsql security definer set search_path = ''
as $$
declare
  v_device public.station_devices := private.device_by_token(p_token);
begin
  if v_device.id is null or not exists (
    select 1 from public.products p where p.id = p_product and p.station_id = v_device.station_id
  ) then
    raise exception 'Esta pantalla ya no está vinculada.' using errcode = '42501';
  end if;
  perform private.write_portions(v_device.branch_id, p_product, p_total);
end;
$$;

-- Carta por QR --------------------------------------------------------------------------------------------------------

create function private.menu_table(p_token text) returns public.dining_tables
language sql stable security definer set search_path = ''
as $$
  select t.* from public.dining_tables t join public.businesses b on b.id = t.business_id
  where t.public_token = p_token and t.active and b.public_menu and private.effective_plan(b.id) <> 'Gratis'
$$;
revoke execute on function private.menu_table(text) from public, anon, authenticated;

create function public.table_view(p_token text) returns jsonb
language plpgsql security definer set search_path = ''
as $$
declare
  v_table public.dining_tables := private.menu_table(p_token);
  v_order public.orders;
  v_day date;
begin
  if v_table.id is null then
    return null;
  end if;
  v_day := private.service_day(v_table.branch_id);
  select * into v_order from public.orders o where o.id = private.table_tab(v_table.id);
  return (
    select jsonb_build_object(
      'table', v_table.name,
      'business', b.name,
      'color', b.color,
      'logo', b.image_path,
      'payQr', b.pay_qr_path,
      'branch', br.name,
      'called', v_table.called_at is not null,
      'menu', coalesce((
        select jsonb_agg(jsonb_build_object(
          'name', p.name, 'description', p.description, 'category', coalesce(c.name, 'Otros'), 'price', i.price,
          'image', p.image_path,
          'soldOut', exists (select 1 from public.dish_portions d where d.product_id = p.id and d.branch_id = br.id and d.day = v_day and d.used >= d.total)
            or coalesce(i.stock = 0, false)
        ) order by c.name nulls last, p.name)
        from public.inventory i
        join public.products p on p.id = i.product_id
        left join public.categories c on c.id = p.category_id
        where i.branch_id = br.id
      ), '[]'),
      'order', case when v_order.id is null then null else jsonb_build_object(
        'status', v_order.status,
        'items', coalesce((
          select jsonb_agg(jsonb_build_object(
            'name', i.name, 'qty', i.qty, 'price', i.unit_price,
            'ready', not exists (select 1 from public.order_tasks t where t.item_id = i.id and t.status <> 'listo'),
            'delivered', i.delivered_at is not null
          ) order by i.created_at, i.name)
          from public.order_items i where i.order_id = v_order.id and i.voided_at is null
        ), '[]')
      ) end
    )
    from public.branches br join public.businesses b on b.id = br.business_id
    where br.id = v_table.branch_id
  );
end;
$$;

-- «Llamar al mesero» o «Pedir la cuenta» desde la mesa. A lo sumo una vez por minuto.
create function public.table_call(p_token text, p_kind text) returns void
language plpgsql security definer set search_path = ''
as $$
declare
  v_table public.dining_tables := private.menu_table(p_token);
  v_order public.orders;
  v_data jsonb;
begin
  if v_table.id is null or p_kind not in ('mesero', 'cuenta') then
    raise exception 'Este QR ya no está activo.' using errcode = 'P0001';
  end if;
  select * into v_table from public.dining_tables where id = v_table.id for update;
  if v_table.called_at > now() - interval '1 minute' and v_table.call_kind = p_kind then
    return;
  end if;
  update public.dining_tables set called_at = now(), call_kind = p_kind where id = v_table.id;
  select * into v_order from public.orders o where o.id = private.table_tab(v_table.id) for update;
  if p_kind = 'cuenta' and v_order.id is not null then
    update public.orders set status = 'por_cobrar', bill_requested_at = coalesce(bill_requested_at, now()) where id = v_order.id;
  end if;
  v_data := jsonb_build_object('table', v_table.name, 'call', p_kind, 'order_id', v_order.id);
  if v_order.waiter_id is not null then
    perform private.notify_branch(v_order.waiter_id, 'table_call', v_table.branch_id, v_data);
  else
    perform private.notify_branch(e.person_id, 'table_call', v_table.branch_id, v_data)
    from public.employees e where e.branch_id = v_table.branch_id and e.status = 'activo' and e.person_id is not null;
  end if;
end;
$$;

revoke execute on function public.pair_station(text, text), public.station_board(text), public.station_set_status(text, uuid, text),
  public.station_set_portions(text, uuid, integer), public.table_view(text), public.table_call(text, text) from public;
grant execute on function public.pair_station(text, text), public.station_board(text), public.station_set_status(text, uuid, text),
  public.station_set_portions(text, uuid, integer), public.table_view(text), public.table_call(text, text) to anon, authenticated;

-- Fotos de la carta: quien no tiene sesión ve las de los negocios que la publicaron.
create function public.public_menu_on(p_path text) returns boolean
language sql stable security definer set search_path = ''
as $$
  select exists (select 1 from public.businesses b where b.id::text = split_part(p_path, '/', 1) and b.public_menu)
$$;
revoke execute on function public.public_menu_on(text) from public;
grant execute on function public.public_menu_on(text) to anon, authenticated;
create policy "Ver fotos de una carta publicada" on storage.objects for select to anon
  using (bucket_id in ('product-images', 'branch-images') and public.public_menu_on(name));

-- En vivo --------------------------------------------------------------------------------------------------------------

-- Aviso sin datos: al canal de la sucursal, al de la dueña y al de las estaciones que tocan.
create function private.broadcast_salon() returns trigger
language plpgsql security definer set search_path = ''
as $$
declare
  v_branch uuid := coalesce(new.branch_id, old.branch_id);
  v_payload jsonb;
begin
  begin
    v_payload := jsonb_build_object('branch', v_branch, 'op', lower(tg_op));
    perform realtime.send(v_payload, 'salon', 'sucursal:' || v_branch, true);
    perform realtime.send(v_payload, 'salon', 'negocio:' || br.business_id, true) from public.branches br where br.id = v_branch;
    if tg_table_name = 'order_tasks' then
      perform realtime.send('{}'::jsonb, 'cambio', 'estacion:' || s.channel_key, true)
      from public.stations s where s.id = coalesce(new.station_id, old.station_id);
    elsif tg_table_name = 'order_items' then
      perform realtime.send('{}'::jsonb, 'cambio', 'estacion:' || s.channel_key, true)
      from public.stations s where s.id in (select t.station_id from public.order_tasks t where t.item_id = coalesce(new.id, old.id));
    end if;
  exception when others then
    raise warning 'broadcast_salon: %', sqlerrm;
  end;
  return null;
end;
$$;
revoke execute on function private.broadcast_salon() from public, anon, authenticated;
create trigger orders_broadcast_tab after insert or update on public.orders
  for each row when (new.kind = 'cuenta') execute function private.broadcast_salon();
create trigger order_items_broadcast after insert or update on public.order_items
  for each row execute function private.broadcast_salon();
create trigger order_tasks_broadcast after insert or update on public.order_tasks
  for each row execute function private.broadcast_salon();
create trigger dining_tables_broadcast after update of called_at on public.dining_tables
  for each row execute function private.broadcast_salon();
create trigger dish_portions_broadcast after insert or update or delete on public.dish_portions
  for each row execute function private.broadcast_salon();

-- El canal de una estación: su clave es un uuid que solo conocen sus pantallas, y el aviso no lleva datos.
create policy "Avisos en vivo: pantallas de estación" on realtime.messages for select to anon
  using (realtime.messages.extension = 'broadcast' and realtime.topic() like 'estacion:%');

-- Los avisos del salón son del momento: se limpian con los recordatorios de turno.
do $$
declare
  v_def text := pg_get_functiondef('private.cleanup_notifications()'::regprocedure);
  v_old text := 'n.kind in (''shift_reminder'', ''shift_closing'')';
begin
  if position(v_old in v_def) = 0 then
    raise exception 'cleanup_notifications cambió: revisa los avisos del salón';
  end if;
  execute replace(v_def, v_old, 'n.kind in (''shift_reminder'', ''shift_closing'', ''dish_ready'', ''table_call'')');
end;
$$;

-- Reportes del salón (dueña) ------------------------------------------------------------------------------------------

create function public.salon_report(p_branch uuid, p_from date, p_to date) returns jsonb
language sql stable security invoker set search_path = ''
as $$
  with tabs as (
    select o.* from public.orders o where o.branch_id = p_branch and o.kind = 'cuenta' and o.business_day between p_from and p_to
  ),
  person as (
    select p.id, btrim(p.first_name || ' ' || p.last_name) as name from public.profiles p
  )
  select jsonb_build_object(
    'waiters', coalesce((
      select jsonb_agg(to_jsonb(w) order by w.total desc) from (
        select coalesce(person.name, 'Sin nombre') as name, count(*) as tabs, sum(x.total) as total, round(sum(x.total) / count(*), 2) as average
        from tabs o
        join lateral (select sum(t.total) as total from public.sale_totals t where t.sale_id = o.sale_id and t.voided_at is null) x on x.total is not null
        left join person on person.id = o.waiter_id
        group by person.name
      ) w), '[]'),
    'voids', coalesce((
      select jsonb_agg(to_jsonb(v) order by v.at desc) from (
        select i.voided_at as at, o.label as tab, i.name, i.qty, i.qty * i.unit_price as amount, i.void_reason as reason, i.waste,
               person.name as person
        from tabs o join public.order_items i on i.order_id = o.id
        left join person on person.id = i.voided_by
        where i.voided_at is not null
      ) v), '[]'),
    'prep', coalesce((
      select jsonb_agg(to_jsonb(k) order by k.station, k.hour) from (
        select s.name as station, extract(hour from t.created_at at time zone 'America/La_Paz')::integer as hour,
               round(avg(extract(epoch from t.ready_at - t.created_at)) / 60, 1) as minutes, count(*) as dishes
        from tabs o
        join public.order_items i on i.order_id = o.id and i.voided_at is null
        join public.order_tasks t on t.item_id = i.id and t.ready_at is not null
        join public.stations s on s.id = t.station_id
        group by s.name, 2
      ) k), '[]')
  )
$$;
revoke execute on function public.salon_report(uuid, date, date) from public, anon;
grant execute on function public.salon_report(uuid, date, date) to authenticated;
