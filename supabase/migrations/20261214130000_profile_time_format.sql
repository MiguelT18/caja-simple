-- Cómo ve cada persona las horas de turnos y horarios: 24 horas («14:00») o 12 horas («2:00 p. m.»). Es solo de
-- presentación: las horas se guardan siempre como time. Se elige al crear el primer negocio y se cambia en Tu cuenta.
alter table public.profiles
  add column time_format text not null default '24' check (time_format in ('24', '12'));

grant update (time_format) on public.profiles to authenticated;
