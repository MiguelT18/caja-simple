-- Los turnos ya no se nombran ni se ordenan a mano: el nombre sale de la hora de inicio y el orden también.
--   Madrugada 00:00–04:59 · Mañana 05:00–11:59 · Tarde 12:00–18:59 · Noche 19:00–23:59
-- Si dos turnos activos de una sucursal caen en la misma franja, llevan la hora: «Mañana 07:00», «Mañana 10:00».
-- Es la misma regla que shiftPeriod y shiftNames de src/lib/dates.ts.

create function private.shift_period(p_start time) returns text
language sql immutable set search_path = ''
as $$
  select case
    when p_start < time '05:00' then 'Madrugada'
    when p_start < time '12:00' then 'Mañana'
    when p_start < time '19:00' then 'Tarde'
    else 'Noche'
  end;
$$;

-- Nombra y ordena los turnos activos de una sucursal. Primero un nombre provisional único (el id): así renombrar no
-- choca con el índice único de nombres (shifts_name_idx) mientras se reparten.
create function private.name_shifts(p_branch uuid) returns void
language plpgsql security definer set search_path = ''
as $$
begin
  -- Marca para shift_auto_name: estos cambios de nombre son del sistema.
  perform set_config('app.naming_shifts', 'on', true);
  update public.shifts set name = id::text where branch_id = p_branch and archived_at is null;
  with ranked as (
    select id, start_time, private.shift_period(start_time) as period,
           count(*) over (partition by private.shift_period(start_time)) as same,
           row_number() over (order by start_time, id) - 1 as pos
    from public.shifts
    where branch_id = p_branch and archived_at is null
  )
  update public.shifts s
  set name = case when r.same > 1 then r.period || ' ' || to_char(r.start_time, 'HH24:MI') else r.period end,
      position = r.pos
  from ranked r
  where s.id = r.id;
  perform set_config('app.naming_shifts', 'off', true);
end;
$$;

-- Antes de guardar: dos turnos activos no pueden empezar a la misma hora (tendrían el mismo nombre), y el nombre que
-- llegue se reemplaza por uno provisional; el definitivo lo pone name_shifts después. Nadie lo cambia a mano.
-- Un turno archivado conserva su nombre: lo muestran los cierres viejos.
create function private.shift_auto_name() returns trigger
language plpgsql security definer set search_path = ''
as $$
begin
  if current_setting('app.naming_shifts', true) = 'on' then
    return new;
  end if;
  if new.archived_at is null and exists (
    select 1 from public.shifts s
    where s.branch_id = new.branch_id and s.archived_at is null and s.id <> new.id and s.start_time = new.start_time
  ) then
    raise exception 'Ya hay un turno que empieza a las %. Elige otra hora de inicio.', to_char(new.start_time, 'HH24:MI')
      using errcode = 'P0001';
  end if;
  if new.archived_at is null and (
    tg_op = 'INSERT' or new.start_time is distinct from old.start_time or old.archived_at is not null
  ) then
    new.name := new.id::text;
  else
    new.name := old.name;
  end if;
  return new;
end;
$$;

create function private.shift_rename_branch() returns trigger
language plpgsql security definer set search_path = ''
as $$
begin
  perform private.name_shifts(new.branch_id);
  return null;
end;
$$;

revoke execute on function private.shift_period(time), private.name_shifts(uuid), private.shift_auto_name(),
  private.shift_rename_branch() from public, anon, authenticated;

create trigger shifts_auto_name before insert or update of name, start_time, archived_at on public.shifts
  for each row execute function private.shift_auto_name();
create trigger shifts_rename_branch after insert or update of start_time, archived_at on public.shifts
  for each row execute function private.shift_rename_branch();

-- Los turnos que ya existen toman su nombre y su orden.
do $$
declare
  v_branch uuid;
begin
  for v_branch in select distinct branch_id from public.shifts where archived_at is null loop
    perform private.name_shifts(v_branch);
  end loop;
end;
$$;
