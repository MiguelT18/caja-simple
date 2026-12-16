-- Plan Caja Fuerte (id interno Pro). Va sola: Postgres no deja usar un valor nuevo de enum en la misma transacción.
alter type public.plan add value if not exists 'Pro';
