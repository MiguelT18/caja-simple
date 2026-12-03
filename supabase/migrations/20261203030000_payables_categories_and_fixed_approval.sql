-- Por pagar (IDEAS.md, tarea 4):
-- 1. Categorías propias del negocio (expense_categories). La dueña las crea ya aprobadas; quien trabaja en el negocio
--    las propone y la dueña las acepta (o las borra). Quien no es la dueña anota pendientes solo con una de la lista.
-- 2. Un pendiente que anotó otra persona (o un reembolso) solo lo corrige o cancela quien lo anotó: la dueña ya no
--    puede bajarle el monto a lo que le deben a una empleada. La dueña sigue decidiendo quién lo paga.
-- 3. Cambiar o quitar un gasto fijo de una sucursal donde trabaja alguien queda «por aceptar» hasta que lo aceptan
--    todas las personas activas de la sucursal (fixed_expense_changes). Sin nadie, se aplica al momento.

alter type public.notification_kind add value if not exists 'category_request';
alter type public.notification_kind add value if not exists 'category_answer';
alter type public.notification_kind add value if not exists 'fixed_change_request';
alter type public.notification_kind add value if not exists 'fixed_change_answer';

-- Categorías de siempre: valen en todos los negocios sin crearlas.
create function private.default_expense_category(p_name text) returns boolean
language sql immutable set search_path = ''
as $$ select lower(btrim(p_name)) = any (array['alquiler', 'sueldos', 'servicios', 'proveedores', 'reembolsos', 'otros']) $$;
revoke execute on function private.default_expense_category(text) from public, anon;
grant execute on function private.default_expense_category(text) to authenticated;

-- 1. Categorías ---------------------------------------------------------------------------------------------------

create table public.expense_categories (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references public.businesses (id) on delete cascade,
  name text not null check (char_length(btrim(name)) between 1 and 40),
  approved boolean not null default false,
  created_by uuid default auth.uid() references public.profiles (id) on delete set null,
  created_at timestamptz not null default now()
);
create unique index expense_categories_name_idx on public.expense_categories (business_id, lower(btrim(name)));
create index expense_categories_created_by_idx on public.expense_categories (created_by);

alter table public.expense_categories enable row level security;
create policy "Ver las categorías de tus negocios" on public.expense_categories for select to authenticated
  using ((select private.is_member(business_id)));
create policy "Crear o proponer categorías" on public.expense_categories for insert to authenticated
  with check ((select private.is_member(business_id)) and created_by = (select auth.uid()));
create policy "La dueña acepta y renombra" on public.expense_categories for update to authenticated
  using ((select private.is_owner(business_id))) with check ((select private.is_owner(business_id)));
create policy "La dueña borra; quien propuso, la suya sin aceptar" on public.expense_categories for delete to authenticated
  using ((select private.is_owner(business_id)) or (not approved and created_by = (select auth.uid())));
create policy "Exige la verificación en dos pasos" on public.expense_categories as restrictive for all to authenticated
  using ((select private.mfa_ok())) with check ((select private.mfa_ok()));
revoke all on public.expense_categories from anon, authenticated;
grant select, delete on public.expense_categories to authenticated;
grant insert (id, business_id, name) on public.expense_categories to authenticated;
grant update (name, approved) on public.expense_categories to authenticated;

-- Al crearla: la de la dueña queda aprobada; la de otra persona, por aceptar, y le llega un aviso a la dueña.
create function private.on_expense_category_insert() returns trigger
language plpgsql security definer set search_path = ''
as $$
declare
  v_owner uuid;
begin
  new.name := btrim(new.name);
  if private.default_expense_category(new.name) then
    raise exception '«%» ya es una de las categorías de siempre.', new.name using errcode = 'P0001';
  end if;
  new.approved := private.is_owner(new.business_id);
  if not new.approved then
    select b.owner_id into v_owner from public.businesses b where b.id = new.business_id;
    insert into public.notifications (user_id, kind, business_id, data)
    values (v_owner, 'category_request', new.business_id, jsonb_build_object(
      'person', private.full_name(new.created_by),
      'category', new.name,
      'branch', (select br.name from public.employees e join public.branches br on br.id = e.branch_id
                 where e.business_id = new.business_id and e.person_id = new.created_by and e.status = 'activo' limit 1)
    ));
  end if;
  return new;
end;
$$;
revoke execute on function private.on_expense_category_insert() from public, anon, authenticated;
create trigger expense_categories_insert before insert on public.expense_categories
  for each row execute function private.on_expense_category_insert();

-- Aceptada o rechazada (borrada sin aceptar): le avisa a quien la propuso.
create function private.on_expense_category_answer() returns trigger
language plpgsql security definer set search_path = ''
as $$
declare
  v_row public.expense_categories := case when tg_op = 'DELETE' then old else new end;
begin
  if v_row.created_by is null or v_row.created_by = (select auth.uid()) then
    return null;
  end if;
  if (tg_op = 'UPDATE' and new.approved and not old.approved) or (tg_op = 'DELETE' and not old.approved) then
    insert into public.notifications (user_id, kind, business_id, data)
    values (v_row.created_by, 'category_answer', v_row.business_id, jsonb_build_object(
      'category', v_row.name,
      'approved', tg_op = 'UPDATE',
      'branch', (select br.name from public.employees e join public.branches br on br.id = e.branch_id
                 where e.business_id = v_row.business_id and e.person_id = v_row.created_by and e.status = 'activo' limit 1)
    ));
  end if;
  return null;
end;
$$;
revoke execute on function private.on_expense_category_answer() from public, anon, authenticated;
create trigger expense_categories_answer after update or delete on public.expense_categories
  for each row execute function private.on_expense_category_answer();

-- Quien no es la dueña anota pendientes solo con una categoría de siempre o una aceptada del negocio.
-- current_user: dentro de las funciones security definer (reembolsos, gastos fijos) no actúa.
create function private.check_pending_category() returns trigger
language plpgsql security invoker set search_path = ''
as $$
begin
  if current_user <> 'authenticated' or private.owns_branch(new.branch_id) or private.default_expense_category(new.category) then
    return new;
  end if;
  if not exists (
    select 1 from public.expense_categories c join public.branches br on br.business_id = c.business_id
    where br.id = new.branch_id and c.approved and lower(btrim(c.name)) = lower(btrim(new.category))
  ) then
    raise exception 'Elige una categoría de la lista. Si falta, propónla y la dueña la acepta.' using errcode = 'P0001';
  end if;
  return new;
end;
$$;
create trigger pending_expenses_category before insert on public.pending_expenses
  for each row execute function private.check_pending_category();

-- 2. Lo que anotó otra persona, solo lo corrige o cancela ella ------------------------------------------------------

create or replace function private.on_pending_update() returns trigger
language plpgsql security definer set search_path = ''
as $$
declare
  v_me uuid := (select auth.uid());
  -- Lo anotó quien lo cambia, o lo generó un gasto fijo (sin autora) y lo cambia la dueña.
  v_mine boolean := old.created_by = v_me or (old.created_by is null and private.owns_branch(old.branch_id));
begin
  if (new.amount, new.due_on) is distinct from (old.amount, old.due_on) then
    if old.created_by is null and not private.owns_branch(old.branch_id) then
      raise exception 'Solo la dueña corrige el monto o el vencimiento de un gasto fijo.' using errcode = '42501';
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
$$;

-- 3. Cambios a un gasto fijo, aceptados por la sucursal --------------------------------------------------------------

create table public.fixed_expense_changes (
  id uuid primary key default gen_random_uuid(),
  fixed_expense_id uuid not null references public.fixed_expenses (id) on delete cascade,
  branch_id uuid not null references public.branches (id) on delete cascade,
  -- Cómo queda (mismas columnas que fixed_expenses) o {"archived": true} para quitarlo; y cómo estaba, para mostrarlo
  -- a quien no puede leer los gastos fijos.
  changes jsonb not null,
  before jsonb not null,
  -- Quienes tienen que aceptarlo: las personas activas de la sucursal al proponerlo (sin la dueña).
  approvers uuid[] not null check (cardinality(approvers) > 0),
  status text not null default 'pendiente' check (status in ('pendiente', 'aplicado', 'rechazado', 'retirado')),
  proposed_by uuid default auth.uid() references public.profiles (id) on delete set null,
  created_at timestamptz not null default now(),
  decided_at timestamptz
);
create unique index fixed_expense_changes_one_pending on public.fixed_expense_changes (fixed_expense_id) where status = 'pendiente';
create index fixed_expense_changes_branch_idx on public.fixed_expense_changes (branch_id, status);
create index fixed_expense_changes_proposed_by_idx on public.fixed_expense_changes (proposed_by);

create table public.fixed_expense_change_votes (
  change_id uuid not null references public.fixed_expense_changes (id) on delete cascade,
  person_id uuid not null references public.profiles (id) on delete cascade,
  accepted boolean not null,
  decided_at timestamptz not null default now(),
  primary key (change_id, person_id)
);
create index fixed_expense_change_votes_person_idx on public.fixed_expense_change_votes (person_id);

alter table public.fixed_expense_changes enable row level security;
alter table public.fixed_expense_change_votes enable row level security;
create policy "Ver los cambios de tus sucursales" on public.fixed_expense_changes for select to authenticated
  using ((select private.can_use_branch(branch_id)));
create policy "Ver quién aceptó" on public.fixed_expense_change_votes for select to authenticated
  using (exists (select 1 from public.fixed_expense_changes c where c.id = change_id and (select private.can_use_branch(c.branch_id))));
create policy "Exige la verificación en dos pasos" on public.fixed_expense_changes as restrictive for all to authenticated
  using ((select private.mfa_ok())) with check ((select private.mfa_ok()));
create policy "Exige la verificación en dos pasos" on public.fixed_expense_change_votes as restrictive for all to authenticated
  using ((select private.mfa_ok())) with check ((select private.mfa_ok()));
-- Se escriben solo con propose_fixed_change, answer_fixed_change y withdraw_fixed_change.
revoke all on public.fixed_expense_changes, public.fixed_expense_change_votes from anon, authenticated;
grant select on public.fixed_expense_changes, public.fixed_expense_change_votes to authenticated;

-- La dueña ya no cambia los gastos fijos directo: pasa por propose_fixed_change (crearlos sigue igual).
revoke update on public.fixed_expenses from authenticated;

-- Quienes aceptan los cambios de una sucursal: su gente activa con cuenta, sin la dueña.
create function private.fixed_approvers(p_branch uuid) returns uuid[]
language sql stable security definer set search_path = ''
as $$
  select coalesce(array_agg(distinct e.person_id), '{}')
  from public.employees e join public.branches br on br.id = e.branch_id join public.businesses b on b.id = br.business_id
  where e.branch_id = p_branch and e.status = 'activo' and e.person_id is not null and e.person_id <> b.owner_id
$$;
revoke execute on function private.fixed_approvers(uuid) from public, anon, authenticated;

create function private.apply_fixed_change(p_fixed uuid, p_changes jsonb) returns void
language plpgsql security definer set search_path = ''
as $$
declare
  v_row public.fixed_expenses;
begin
  if coalesce((p_changes ->> 'archived')::boolean, false) then
    update public.fixed_expenses set archived_at = now() where id = p_fixed and archived_at is null;
    return;
  end if;
  select * into v_row from public.fixed_expenses where id = p_fixed;
  v_row := jsonb_populate_record(v_row, p_changes - 'id' - 'branch_id' - 'archived_at');
  update public.fixed_expenses
  set concept = v_row.concept, category = v_row.category, amount = v_row.amount, frequency = v_row.frequency,
      starts_on = v_row.starts_on, grace_days = v_row.grace_days, employee_id = v_row.employee_id, payer = v_row.payer
  where id = p_fixed;
end;
$$;
revoke execute on function private.apply_fixed_change(uuid, jsonb) from public, anon, authenticated;

-- La dueña cambia (o quita, {"archived": true}) un gasto fijo. Sin nadie que acepte, se aplica; si no, queda por
-- aceptar (reemplaza al que estuviera pendiente) y le avisa a cada persona. Devuelve 'aplicado' o 'pendiente'.
create function private.propose_fixed_change(p_fixed uuid, p_changes jsonb) returns text
language plpgsql security definer set search_path = ''
as $$
declare
  v_fixed public.fixed_expenses;
  v_approvers uuid[];
  v_change uuid;
begin
  if not private.mfa_ok() then
    raise exception 'Escribe el código de tu app de autenticación para seguir.' using errcode = '42501';
  end if;
  select * into v_fixed from public.fixed_expenses where id = p_fixed and archived_at is null for update;
  if not found or not private.owns_branch(v_fixed.branch_id) then
    raise exception 'Ese gasto fijo ya no existe.' using errcode = 'P0001';
  end if;
  v_approvers := private.fixed_approvers(v_fixed.branch_id);
  update public.fixed_expense_changes set status = 'retirado', decided_at = now() where fixed_expense_id = p_fixed and status = 'pendiente';
  if cardinality(v_approvers) = 0 then
    perform private.apply_fixed_change(p_fixed, p_changes);
    return 'aplicado';
  end if;
  insert into public.fixed_expense_changes (fixed_expense_id, branch_id, changes, before, approvers)
  values (p_fixed, v_fixed.branch_id, p_changes, to_jsonb(v_fixed) - 'id' - 'branch_id' - 'archived_at', v_approvers)
  returning id into v_change;
  insert into public.notifications (user_id, kind, business_id, data)
  select a, 'fixed_change_request', br.business_id, jsonb_build_object(
    'concept', v_fixed.concept,
    'archived', coalesce((p_changes ->> 'archived')::boolean, false),
    'branch', br.name
  )
  from unnest(v_approvers) a, public.branches br where br.id = v_fixed.branch_id;
  return 'pendiente';
end;
$$;

-- Aceptar o rechazar un cambio. Con todos de acuerdo se aplica; con un rechazo se descarta. Le avisa a la dueña.
create function private.answer_fixed_change(p_change uuid, p_accept boolean) returns text
language plpgsql security definer set search_path = ''
as $$
declare
  v_me uuid := (select auth.uid());
  v_change public.fixed_expense_changes;
  v_status text;
begin
  if not private.mfa_ok() then
    raise exception 'Escribe el código de tu app de autenticación para seguir.' using errcode = '42501';
  end if;
  select * into v_change from public.fixed_expense_changes where id = p_change for update;
  if not found or v_change.status <> 'pendiente' then
    raise exception 'Ese cambio ya no está por aceptar.' using errcode = 'P0001';
  end if;
  if not v_me = any (v_change.approvers) then
    raise exception 'Este cambio no te toca aceptarlo.' using errcode = '42501';
  end if;
  insert into public.fixed_expense_change_votes (change_id, person_id, accepted) values (p_change, v_me, p_accept)
  on conflict (change_id, person_id) do update set accepted = excluded.accepted, decided_at = now();

  if not p_accept then
    v_status := 'rechazado';
  elsif not exists (
    select 1 from unnest(v_change.approvers) a
    where not exists (select 1 from public.fixed_expense_change_votes v where v.change_id = p_change and v.person_id = a and v.accepted)
  ) then
    v_status := 'aplicado';
    perform private.apply_fixed_change(v_change.fixed_expense_id, v_change.changes);
  else
    return 'pendiente';
  end if;

  update public.fixed_expense_changes set status = v_status, decided_at = now() where id = p_change;
  insert into public.notifications (user_id, kind, business_id, data)
  select b.owner_id, 'fixed_change_answer', b.id, jsonb_build_object(
    'concept', v_change.before ->> 'concept',
    'approved', v_status = 'aplicado',
    'person', private.full_name(v_me),
    'branch', br.name
  )
  from public.branches br join public.businesses b on b.id = br.business_id where br.id = v_change.branch_id;
  return v_status;
end;
$$;

-- La dueña retira un cambio que todavía nadie terminó de aceptar.
create function private.withdraw_fixed_change(p_change uuid) returns void
language plpgsql security definer set search_path = ''
as $$
begin
  if not private.mfa_ok() then
    raise exception 'Escribe el código de tu app de autenticación para seguir.' using errcode = '42501';
  end if;
  update public.fixed_expense_changes c set status = 'retirado', decided_at = now()
  where c.id = p_change and c.status = 'pendiente' and private.owns_branch(c.branch_id);
  if not found then
    raise exception 'Ese cambio ya no está por aceptar.' using errcode = 'P0001';
  end if;
end;
$$;

create function public.propose_fixed_change(p_fixed uuid, p_changes jsonb) returns text
language sql security invoker set search_path = '' as $$ select private.propose_fixed_change(p_fixed, p_changes) $$;
create function public.answer_fixed_change(p_change uuid, p_accept boolean) returns text
language sql security invoker set search_path = '' as $$ select private.answer_fixed_change(p_change, p_accept) $$;
create function public.withdraw_fixed_change(p_change uuid) returns void
language sql security invoker set search_path = '' as $$ select private.withdraw_fixed_change(p_change) $$;

revoke execute on function private.propose_fixed_change(uuid, jsonb), public.propose_fixed_change(uuid, jsonb),
  private.answer_fixed_change(uuid, boolean), public.answer_fixed_change(uuid, boolean),
  private.withdraw_fixed_change(uuid), public.withdraw_fixed_change(uuid) from public, anon;
grant execute on function private.propose_fixed_change(uuid, jsonb), public.propose_fixed_change(uuid, jsonb),
  private.answer_fixed_change(uuid, boolean), public.answer_fixed_change(uuid, boolean),
  private.withdraw_fixed_change(uuid), public.withdraw_fixed_change(uuid) to authenticated;

-- La página de Por pagar se entera en vivo, como con los pendientes.
create trigger fixed_expense_changes_broadcast after insert or update on public.fixed_expense_changes
  for each row execute function private.broadcast_till();
