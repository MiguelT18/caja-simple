-- El tipo de cambio que llega de la API se guardaba con cualquier valor mayor que 0. Ahora se descarta (y queda el
-- último bueno, como cuando la API falla) si salta más de un 20 % respecto del último guardado o si su fecha es de más
-- de 2 días adelante: un error de la API no cambia los precios en Bs de /planes ni los cobros.
create or replace function private.store_rate() returns void
language plpgsql security definer set search_path = ''
as $$
declare
  v_tc jsonb;
  v_value numeric;
  v_date date;
  v_last numeric;
begin
  select r.content::jsonb -> 'tc_oficial' into v_tc
  from private.rate_requests q
  join net._http_response r on r.id = q.id
  where r.status_code = 200
  order by q.requested_at desc
  limit 1;
  v_value := (v_tc ->> 'valor')::numeric;
  v_date := (v_tc ->> 'fecha')::date;
  select usd_bob into v_last from public.exchange_rates order by date desc limit 1;
  if v_value is null or v_value <= 0 or v_date is null then
    null; -- Sin respuesta: current_rate sigue con el último.
  elsif v_date > private.today() + 2 then
    raise warning 'store_rate: fecha % muy adelante; no se guarda', v_date;
  elsif v_last is not null and abs(v_value - v_last) > v_last * 0.2 then
    raise warning 'store_rate: % se aleja más de 20 %% del último (%); no se guarda', v_value, v_last;
  else
    insert into public.exchange_rates (date, usd_bob, source)
    values (v_date, v_value, 'BCB (vía apibcb.cucu.bo)')
    on conflict (date) do update set usd_bob = excluded.usd_bob, source = excluded.source, fetched_at = now();
  end if;
  delete from private.rate_requests where requested_at < now() - interval '7 days';
exception when others then
  raise warning 'store_rate: no se pudo leer el tipo de cambio: %', sqlerrm;
end;
$$;
