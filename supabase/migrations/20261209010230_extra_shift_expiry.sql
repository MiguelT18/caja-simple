-- Los pedidos de horas extra vencen: si la dueña no responde en 2 horas (expires_at), ya no se aceptan, dejan de estar
-- pendientes (campana, barra del turno) y el cron extra-shift-expiry los pasa a 'vencida'. Quien pidió puede volver a pedir.
-- Lo aceptado sigue valiendo 12 horas para abrir (private.check_shift_schedule, sin cambios).

-- Compartido con reopen_requests, que no lo usa. Va sin usarse en esta migración: un valor nuevo del enum no sirve
-- hasta que se confirma la transacción (por eso las funciones de abajo son plpgsql).
alter type public.reopen_status add value if not exists 'vencida';

alter table public.extra_shift_requests add column expires_at timestamptz;
update public.extra_shift_requests set expires_at = created_at + interval '2 hours';
alter table public.extra_shift_requests
  alter column expires_at set default now() + interval '2 hours',
  alter column expires_at set not null;
comment on column public.extra_shift_requests.expires_at is 'Hasta cuándo la dueña puede responder (2 horas por defecto).';
create index extra_shift_requests_expiring_idx on public.extra_shift_requests (expires_at) where status = 'pendiente';

-- Pasa a 'vencida' lo pendiente que ya venció y marca leído el aviso de la dueña. La usan el cron y request_extra_shift.
create function private.expire_extra_shifts() returns void
language plpgsql security definer set search_path = ''
as $$
begin
  with expired as (
    update public.extra_shift_requests set status = 'vencida'
    where status = 'pendiente' and expires_at <= now()
    returning id
  )
  update public.notifications n set read_at = coalesce(n.read_at, now())
  from expired e where n.extra_request_id = e.id and n.kind = 'extra_shift_request';
end;
$$;
revoke execute on function private.expire_extra_shifts() from public, anon, authenticated;
select cron.schedule('extra-shift-expiry', '*/5 * * * *', 'select private.expire_extra_shifts()');

-- Igual que antes, pero primero vence lo viejo: un pedido vencido no impide pedir otra vez.
create or replace function private.request_extra_shift(p_shift uuid, p_reason text) returns uuid
language plpgsql security definer set search_path = ''
as $$
declare
  v_me uuid := (select auth.uid());
  v_shift public.shifts;
  v_emp public.employees;
  v_owner uuid;
  v_business uuid;
  v_request uuid;
begin
  if not private.mfa_ok() then
    raise exception 'Escribe el código de tu app de autenticación para seguir.' using errcode = '42501';
  end if;
  select * into v_shift from public.shifts s where s.id = p_shift and s.archived_at is null;
  select * into v_emp from public.employees e
  where e.person_id = v_me and e.branch_id = v_shift.branch_id and e.shift_ids @> array[p_shift] and e.status = 'activo';
  if v_shift.id is null or v_emp.id is null then
    raise exception 'Solo puedes pedir horas extra en tus propios turnos.' using errcode = '42501';
  end if;
  if private.in_shift_window(v_shift.start_time, v_shift.end_time, (now() at time zone 'America/La_Paz')::time,
                             v_emp.open_early_min, v_emp.open_late_min)
     and private.shift_closed_reason(p_shift, private.shift_date(p_shift)) is null then
    raise exception 'El turno % está en tu horario: ábrelo directamente.', lower(v_shift.name) using errcode = 'P0001';
  end if;
  if exists (select 1 from public.shift_closes c where c.branch_id = v_shift.branch_id and c.status = 'en-curso') then
    raise exception 'Ya hay un turno abierto en esta sucursal. Ciérralo antes de pedir otro.' using errcode = 'P0001';
  end if;
  if exists (select 1 from public.shift_closes c where c.shift_id = p_shift and c.business_date = private.shift_date(p_shift)) then
    raise exception 'El turno % ya se abrió hoy. Pide reabrirlo.', lower(v_shift.name) using errcode = 'P0001';
  end if;
  perform private.expire_extra_shifts();
  if exists (select 1 from public.extra_shift_requests r where r.shift_id = p_shift and r.requested_by = v_me and r.status = 'pendiente') then
    raise exception 'Ya pediste abrir este turno. Espera la respuesta de quien administra el negocio.' using errcode = 'P0001';
  end if;

  insert into public.extra_shift_requests (shift_id, branch_id, requested_by, reason)
  values (p_shift, v_shift.branch_id, v_me, nullif(btrim(p_reason), ''))
  returning id into v_request;

  select b.id, b.owner_id into v_business, v_owner
  from public.branches br join public.businesses b on b.id = br.business_id where br.id = v_shift.branch_id;
  insert into public.notifications (user_id, kind, business_id, extra_request_id, data)
  values (v_owner, 'extra_shift_request', v_business, v_request, jsonb_build_object(
    'person', private.full_name(v_me),
    'branch', (select br.name from public.branches br where br.id = v_shift.branch_id),
    'shift', v_shift.name,
    'start', to_char(v_shift.start_time, 'HH24:MI'),
    'end', to_char(v_shift.end_time, 'HH24:MI'),
    'at', to_char(now() at time zone 'America/La_Paz', 'HH24:MI'),
    'reason', nullif(btrim(p_reason), '')
  ));
  return v_request;
end;
$$;

-- Igual que antes, pero un pedido vencido ya no se responde (aunque el cron todavía no lo haya marcado).
create or replace function private.answer_extra_shift(p_request uuid, p_accept boolean) returns void
language plpgsql security definer set search_path = ''
as $$
declare
  v_request public.extra_shift_requests;
begin
  if not private.mfa_ok() then
    raise exception 'Escribe el código de tu app de autenticación para seguir.' using errcode = '42501';
  end if;
  select * into v_request from public.extra_shift_requests r where r.id = p_request for update;
  if v_request.id is null or not private.owns_branch(v_request.branch_id) then
    raise exception 'Solo quien administra el negocio responde estos pedidos.' using errcode = '42501';
  end if;
  if v_request.status = 'vencida' or (v_request.status = 'pendiente' and v_request.expires_at <= now()) then
    raise exception 'Ese pedido venció sin respuesta. Si hace falta, que lo vuelvan a pedir.' using errcode = 'P0001';
  end if;
  if v_request.status <> 'pendiente' then
    raise exception 'Ese pedido ya se respondió.' using errcode = 'P0001';
  end if;

  update public.extra_shift_requests
  set status = case when p_accept then 'aceptada'::public.reopen_status else 'rechazada' end,
      decided_by = (select auth.uid()), decided_at = now()
  where id = p_request;
  update public.notifications set read_at = coalesce(read_at, now())
  where extra_request_id = p_request and user_id = (select auth.uid());

  if v_request.requested_by is not null then
    perform private.notify(v_request.requested_by, 'extra_shift_answer',
      (select br.business_id from public.branches br where br.id = v_request.branch_id), null,
      jsonb_build_object(
        'accepted', p_accept,
        'person', private.full_name((select auth.uid())),
        'branch', (select br.name from public.branches br where br.id = v_request.branch_id),
        'shift', (select s.name from public.shifts s where s.id = v_request.shift_id)
      ));
  end if;
end;
$$;

-- Pendiente: igual que antes, y un pedido de horas extra vencido ya no lo está.
create or replace function private.notification_pending(n public.notifications) returns boolean
language sql stable security definer set search_path = ''
as $$
  select case
    when n.reopen_request_id is not null then exists (select 1 from public.reopen_requests r where r.id = n.reopen_request_id and r.status = 'pendiente')
    when n.extra_request_id is not null then exists (select 1 from public.extra_shift_requests r where r.id = n.extra_request_id and r.status = 'pendiente' and r.expires_at > now())
    when n.join_request_id is not null then exists (select 1 from public.join_requests r where r.id = n.join_request_id and r.status = 'pendiente')
    when n.stock_request_id is not null then exists (select 1 from public.stock_requests r where r.id = n.stock_request_id and r.status = 'pendiente')
    when n.stock_delivery_id is not null then exists (select 1 from public.stock_deliveries d where d.id = n.stock_delivery_id and d.status = 'pendiente')
    when n.employee_id is not null and n.kind = 'invitation' then exists (select 1 from public.employees e where e.id = n.employee_id and e.status = 'invitado')
    else false
  end
$$;
