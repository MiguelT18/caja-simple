-- Meseros: personas del equipo que atienden mesas pero no manejan dinero (employees.handles_cash = false).
-- No abren ni cierran turnos, no venden ni cobran, no registran gastos y no leen ventas, gastos ni cierres.
-- Se cuentan aparte: Caja incluye 3 personas de caja y 5 meseros; Caja Fuerte, sin tope.

alter table public.employees add column handles_cash boolean not null default true;
grant insert (handles_cash), update (handles_cash) on public.employees to authenticated;

-- Operar la caja: ficha activa que maneja dinero (o la dueña en Libreta).
create or replace function private.works_in_branch(p_branch uuid) returns boolean
language sql stable security definer set search_path = ''
as $$
  select exists (
    select 1 from public.employees e
    where e.branch_id = p_branch and e.person_id = (select auth.uid()) and e.status = 'activo' and e.handles_cash
  ) or private.owner_runs_cash(p_branch)
$$;

-- Ver dinero de la sucursal: la dueña o quien lo maneja.
create function private.sees_cash(p_branch uuid) returns boolean
language sql stable security definer set search_path = ''
as $$
  select private.owns_branch(p_branch) or exists (
    select 1 from public.employees e
    where e.branch_id = p_branch and e.person_id = (select auth.uid()) and e.status = 'activo' and e.handles_cash
  )
$$;
revoke execute on function private.sees_cash(uuid) from public, anon;
grant execute on function private.sees_cash(uuid) to authenticated;

-- my_branches solo lo usan las políticas de lectura de ventas, gastos, cierres y retiros: el mesero queda fuera.
create or replace function private.my_branches() returns setof uuid
language sql stable security definer set search_path = ''
as $$
  select br.id from public.branches br join public.businesses b on b.id = br.business_id
  where b.owner_id = (select auth.uid())
  union
  select e.branch_id from public.employees e
  where e.person_id = (select auth.uid()) and e.status = 'activo' and e.handles_cash
$$;

alter policy "Ver los pendientes de tus sucursales" on public.pending_expenses using ((select private.sees_cash(branch_id)));
alter policy "Ver los pagos de tus sucursales" on public.pending_payments using ((select private.sees_cash(branch_id)));
alter policy "Ver adelantos de tus sucursales" on public.order_deposits using ((select private.sees_cash(branch_id)));

-- Topes --------------------------------------------------------------------------------------------------------------

create or replace function private.team_size(p_business uuid) returns integer
language sql stable security definer set search_path = ''
as $$
  select count(*)::integer from public.employees e join public.businesses b on b.id = e.business_id
  where e.business_id = p_business and e.person_id is distinct from b.owner_id and e.handles_cash
$$;

create function private.waiter_cap(p_business uuid) returns integer
language sql stable security definer set search_path = ''
as $$
  select case private.effective_plan(p_business) when 'Gratis' then 0 when 'Pro' then null else 5 end
$$;
revoke execute on function private.waiter_cap(uuid) from public, anon;
grant execute on function private.waiter_cap(uuid) to authenticated;

create or replace function private.check_employee_limit() returns trigger
language plpgsql security definer set search_path = ''
as $$
declare
  v_cap integer;
  v_count integer;
begin
  if new.person_id is not null and new.person_id = (select b.owner_id from public.businesses b where b.id = new.business_id) then
    return new;
  end if;
  if tg_op = 'UPDATE' and new.handles_cash = old.handles_cash then
    return new;
  end if;
  -- Bloquea el negocio: dos invitaciones a la vez no pasan el tope.
  perform 1 from public.businesses b where b.id = new.business_id for update;
  v_cap := case when new.handles_cash then private.employee_cap(new.business_id) else private.waiter_cap(new.business_id) end;
  if v_cap is null then
    return new;
  end if;
  if v_cap = 0 then
    raise exception 'El plan Libreta es para quien atiende solo su negocio. Para sumar a alguien al equipo, pasa al plan Caja.'
      using errcode = 'P0001';
  end if;
  select count(*) into v_count from public.employees e join public.businesses b on b.id = e.business_id
  where e.business_id = new.business_id and e.person_id is distinct from b.owner_id
    and e.handles_cash = new.handles_cash and e.id <> new.id;
  if v_count >= v_cap then
    if new.handles_cash then
      raise exception 'El plan Caja incluye hasta % personas de caja. Para sumar más, pasa al plan Caja Fuerte.', v_cap using errcode = 'P0001';
    end if;
    raise exception 'El plan Caja incluye hasta % meseros. Para sumar más, pasa al plan Caja Fuerte.', v_cap using errcode = 'P0001';
  end if;
  return new;
end;
$$;

drop trigger employees_check_limit on public.employees;
create trigger employees_check_limit before insert or update of handles_cash on public.employees
  for each row execute function private.check_employee_limit();

-- Los recordatorios de abrir el turno son de quien maneja la caja.
do $$
declare
  v_def text := pg_get_functiondef('private.shift_reminders()'::regprocedure);
begin
  if position('e.status = ''activo'' and e.person_id is not null' in v_def) = 0 then
    raise exception 'shift_reminders cambió: revisa el filtro de meseros';
  end if;
  execute replace(v_def, 'e.status = ''activo'' and e.person_id is not null', 'e.status = ''activo'' and e.person_id is not null and e.handles_cash');
end;
$$;
