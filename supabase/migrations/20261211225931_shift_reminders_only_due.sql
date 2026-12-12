-- shift_reminders corre cada minuto y era el 56 % del tiempo de la base en producción (pg_stat_statements, 30 oct–11 dic):
-- recorría todos los turnos y buscaba su cierre abierto uno por uno, aunque casi nunca toca avisar.
-- Cada aviso sale solo cuando el inicio o el cierre de un turno está exactamente a 5 minutos (antes o después),
-- así que el where filtra esos turnos primero. El cuerpo del ciclo no cambia: mismos avisos, mismas condiciones.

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
      -- Solo los turnos que abren o cierran justo dentro de 5 minutos, o hace 5 (los únicos que pueden avisar ahora).
      and (((extract(hour from s.start_time)::int * 60 + extract(minute from s.start_time)::int - v_minute) % 1440 + 1440) % 1440 in (5, 1435)
        or ((extract(hour from s.end_time)::int * 60 + extract(minute from s.end_time)::int - v_minute) % 1440 + 1440) % 1440 in (5, 1435))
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

-- pg_cron guarda una fila por corrida (~1.440 al día solo de shift_reminders) y nunca las borra.
select cron.schedule('cron-history-cleanup', '30 4 * * *', $$delete from cron.job_run_details where end_time < now() - interval '7 days'$$);
