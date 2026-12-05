-- Ayuda y comentarios: al reportar un problema se elige de qué tipo es.
-- Admite null: los problemas ya enviados no tienen tipo; la app lo exige en los nuevos (Action sendFeedback).

alter table public.feedback
  add column problem_type text
    check (problem_type in ('funcional', 'datos', 'visual', 'rendimiento', 'otro'))
    check (problem_type is null or kind = 'problema');
grant insert (problem_type) on public.feedback to authenticated;
