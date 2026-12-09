-- Libreta (plan Gratis): no hay empleados, así que la dueña opera la caja de sus sucursales sin ficha de empleada.
-- Abre cualquier turno activo a cualquier hora (sin horario ni días hábiles), vende, registra gastos y cierra.
-- En Caja y Caja Fuerte sigue la regla de 20261121134957_owner_does_not_operate_cash.sql. Ver IDEAS.md › 4.3.

create function private.owner_runs_cash(p_branch uuid) returns boolean
language sql stable security definer set search_path = ''
as $$
  select exists (
    select 1 from public.branches br join public.businesses b on b.id = br.business_id
    where br.id = p_branch and b.owner_id = (select auth.uid()) and private.effective_plan(b.id) = 'Gratis'
  )
$$;
revoke execute on function private.owner_runs_cash(uuid) from public, anon;
grant execute on function private.owner_runs_cash(uuid) to authenticated;

-- Operar la caja = tener ficha activa en esa sucursal, o ser la dueña en Libreta.
create or replace function private.works_in_branch(p_branch uuid) returns boolean
language sql stable security definer set search_path = ''
as $$
  select exists (
    select 1 from public.employees e
    where e.branch_id = p_branch and e.person_id = (select auth.uid()) and e.status = 'activo'
  ) or private.owner_runs_cash(p_branch)
$$;

-- Igual que en 20261128031500_shift_margins_and_extra_hours.sql, más: la dueña en Libreta abre sin horario.
create or replace function private.check_shift_schedule() returns trigger
language plpgsql security definer set search_path = ''
as $$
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
