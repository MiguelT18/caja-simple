-- Anuncia la versión actual (un solo aviso, con las notas de las versiones intermedias que nunca se anunciaron):
--   psql "$DB_URL" -v ON_ERROR_STOP=1 -v rel="$(node scripts/release/notes.ts "$ANUNCIADAS")" -f scripts/release/announce.sql
-- Las intermedias quedan marcadas como anunciadas: no salen solas después.
select private.announce_release(:'rel'::jsonb) as avisos;
insert into public.app_releases (version)
select jsonb_array_elements_text(coalesce((:'rel'::jsonb) -> 'also', '[]')) on conflict do nothing;
