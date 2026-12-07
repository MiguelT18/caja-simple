-- Menos avisos de turno (la Bandeja se llenaba de recordatorios):
-- · Abrir: un solo recordatorio, 5 minutos antes, a quienes trabajan en el turno. A la dueña solo si la sucursal no
--   tiene equipo (la atiende ella); si hay equipo pero nadie en ese turno, le llega la excepción («sin abrir»).
-- · Cerrar: aviso nuevo `shift_closing`, 5 minutos antes de la hora de cierre, a quien abrió el turno (sigue abierto).
-- · Vencen: el recordatorio se borra al abrir el turno o cuando llega «sin abrir»; el de cierre, al cerrarlo; y los dos
--   a las 24 horas (limpieza cada hora). Los destacados se quedan.
alter type public.notification_kind add value if not exists 'shift_closing';

-- Para borrar los recordatorios de un turno (data.shift_id) sin recorrer la tabla.
create index if not exists notifications_shift_idx on public.notifications ((data ->> 'shift_id')) where data ? 'shift_id';

/** Borra los recordatorios (de abrir o de cerrar) de un turno que ya no sirven. */
create or replace function private.expire_shift_notices(p_shift uuid, p_kind public.notification_kind)
returns void
language sql security definer set search_path = ''
as $$
  delete from public.notifications n
  where n.data ? 'shift_id' and n.data ->> 'shift_id' = p_shift::text and n.kind = p_kind and n.starred_at is null
$$;
revoke execute on function private.expire_shift_notices(uuid, public.notification_kind) from public, anon, authenticated;

create or replace function private.shift_reminders()
returns void
language plpgsql security definer set search_path = ''
as $$
declare
  v_now timestamp := date_trunc('minute', now() at time zone 'America/La_Paz');
  v_minute int := extract(hour from v_now)::int * 60 + extract(minute from v_now)::int;
  r record;
  v_open public.shift_closes;
  v_data jsonb;
begin
  -- shortcut: si el cron se salta un minuto, ese recordatorio no sale; si hace falta, guardar cuáles ya se mandaron.
  for r in
    select s.id, s.name, to_char(s.start_time, 'HH24:MI') as start, to_char(s.end_time, 'HH24:MI') as end_at,
           br.id as branch_id, br.business_id, br.name as branch, b.owner_id,
           -- Minutos hasta la hora de abrir (cruza la medianoche: 00:30 se avisa a las 23:30).
           ((extract(hour from s.start_time)::int * 60 + extract(minute from s.start_time)::int - v_minute) % 1440 + 1440) % 1440 as until,
           -- Minutos hasta la hora de cierre y desde ella.
           ((extract(hour from s.end_time)::int * 60 + extract(minute from s.end_time)::int - v_minute) % 1440 + 1440) % 1440 as to_end,
           ((v_minute - extract(hour from s.end_time)::int * 60 - extract(minute from s.end_time)::int) % 1440 + 1440) % 1440 as past_end
    from public.shifts s
    join public.branches br on br.id = s.branch_id
    join public.businesses b on b.id = br.business_id
    where s.archived_at is null
  loop
    select * into v_open from public.shift_closes c where c.shift_id = r.id and c.status = 'en-curso';
    if v_open.id is not null then
      if r.to_end = 5 then
        -- A punto de cerrar: a quien lo abrió (o a la dueña, si no se sabe quién).
        perform private.notify(coalesce(v_open.opened_by, r.owner_id), 'shift_closing', r.business_id, null, jsonb_build_object(
          'branch', r.branch, 'shift', r.name, 'end', r.end_at, 'shift_id', r.id
        ));
      elsif r.past_end = 5 then
        -- Abierto 5 minutos después de su hora de cierre (un turno olvidado vuelve a avisar cada día a esa hora).
        v_data := jsonb_build_object('branch', r.branch, 'shift', r.name, 'end', r.end_at, 'person', private.full_name(v_open.opened_by));
        perform private.notify(r.owner_id, 'shift_overdue', r.business_id, null, v_data);
        if v_open.opened_by is not null and v_open.opened_by <> r.owner_id then
          perform private.notify(v_open.opened_by, 'shift_overdue', r.business_id, null, v_data);
        end if;
      end if;
      continue;
    end if;

    if r.until = 5 then
      -- El día en que empieza (a las 23:55, el de un turno de 00:00 es mañana).
      continue when private.shift_closed_reason(r.id, (v_now + r.until * interval '1 minute')::date) is not null;
      v_data := jsonb_build_object('branch', r.branch, 'shift', r.name, 'start', r.start, 'minutes', r.until, 'shift_id', r.id);
      if exists (select 1 from public.employees e where e.shift_ids @> array[r.id] and e.status = 'activo' and e.person_id is not null) then
        perform private.notify(e.person_id, 'shift_reminder', r.business_id, e.id, v_data)
        from public.employees e where e.shift_ids @> array[r.id] and e.status = 'activo' and e.person_id is not null;
      elsif not exists (select 1 from public.employees e where e.branch_id = r.branch_id and e.status = 'activo' and e.person_id is not null) then
        perform private.notify(r.owner_id, 'shift_reminder', r.business_id, null, v_data);
      end if;
    elsif r.until = 1435 -- 5 minutos tarde
      and private.shift_closed_reason(r.id, (v_now - interval '5 minutes')::date) is null
      and not exists (select 1 from public.shift_closes c
                      where c.shift_id = r.id and c.business_date = (v_now - interval '5 minutes')::date) then
      -- «Sin abrir» reemplaza al recordatorio: la hora ya pasó.
      perform private.expire_shift_notices(r.id, 'shift_reminder');
      perform private.notify(r.owner_id, 'shift_late', r.business_id, null, jsonb_build_object(
        'branch', r.branch, 'shift', r.name, 'start', r.start
      ));
    end if;
  end loop;
end;
$$;

-- Abrir el turno vence su recordatorio; cerrarlo, el de cierre.
create or replace function private.expire_shift_notices_on_close()
returns trigger
language plpgsql security definer set search_path = ''
as $$
begin
  if tg_op = 'INSERT' then
    perform private.expire_shift_notices(new.shift_id, 'shift_reminder');
  elsif old.status = 'en-curso' and new.status <> 'en-curso' then
    perform private.expire_shift_notices(new.shift_id, 'shift_closing');
  end if;
  return null;
end;
$$;
create trigger shift_closes_expire_notices
  after insert or update of status on public.shift_closes
  for each row execute function private.expire_shift_notices_on_close();

-- La limpieza también vence los recordatorios de más de 24 horas; corre cada hora en vez de cada día.
create or replace function private.cleanup_notifications() returns integer
language plpgsql security definer set search_path = ''
as $$
declare
  v_count integer;
begin
  delete from public.notifications n
  where n.starred_at is null
    and (
      (n.kind in ('shift_reminder', 'shift_closing') and n.created_at < now() - interval '24 hours')
      or (n.created_at < now() - interval '90 days' and not private.notification_pending(n))
    );
  get diagnostics v_count = row_count;
  return v_count;
end;
$$;
select cron.unschedule('notifications-cleanup');
select cron.schedule('notifications-cleanup', '15 * * * *', 'select private.cleanup_notifications()');

-- Lo acumulado: los recordatorios viejos ya no sirven.
delete from public.notifications where kind = 'shift_reminder' and starred_at is null and created_at < now() - interval '24 hours';
