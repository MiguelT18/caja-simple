-- Anuncia la versión actual: psql "$DB_URL" -v ON_ERROR_STOP=1 -v rel="$(node scripts/release/notes.ts)" -f scripts/release/announce.sql
select private.announce_release(:'rel'::jsonb) as avisos;
