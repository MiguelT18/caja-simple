-- Bono del afiliado por partes, mes gratis y puesta en marcha. Corre con `pnpm dlx supabase@3.0.0 test db`; todo se deshace.
begin;
create extension if not exists pgtap with schema extensions;
set search_path = public, extensions;
select plan(18);

insert into auth.users (instance_id, id, aud, role, email, encrypted_password, email_confirmed_at, raw_app_meta_data,
  raw_user_meta_data, created_at, updated_at, confirmation_token, recovery_token, email_change_token_new, email_change)
select '00000000-0000-0000-0000-000000000000', id, 'authenticated', 'authenticated', email, '', now(), '{}',
  jsonb_build_object('first_name', split_part(email, '@', 1), 'last_name', 'Prueba'), now(), now(), '', '', '', ''
from (values
  ('10000000-0000-4000-b000-000000000001'::uuid, 'afiliado@bono.test'),
  ('10000000-0000-4000-b000-000000000002'::uuid, 'duena@bono.test')
) u (id, email);
insert into public.affiliates (id, code) values ('10000000-0000-4000-b000-000000000001', 'bono-prueba');

create function pg_temp.business(p_name text) returns uuid language plpgsql as $$
declare v_id uuid;
begin
  insert into public.businesses (name, slug, owner_id, kind, description)
  values (p_name, p_name, '10000000-0000-4000-b000-000000000002', 'tienda', 'Negocio de prueba del bono.')
  returning id into v_id;
  update public.businesses set referred_by = '10000000-0000-4000-b000-000000000001' where id = v_id;
  return v_id;
end $$;

-- Crea y activa un cobro.
create function pg_temp.pay(p_business uuid, p_plan public.plan default 'Negocio', p_period public.plan_period default 'mensual',
  p_discount numeric default 0) returns uuid language plpgsql as $$
declare v_id uuid;
begin
  insert into public.plan_charges (business_id, plan, period, extra_branches, discount, discount_reason, usd, rate, rate_date, tax_rate, amount_bs, method, expires_at)
  values (p_business, p_plan, p_period, 0, p_discount, case when p_discount > 0 then 'fundador' end, 15, 11.78, current_date, 0, 177, 'qr', now() + interval '1 day')
  returning id into v_id;
  perform private.activate_plan_charge(v_id);
  return v_id;
end $$;

create function pg_temp.bonus(p_business uuid) returns int[] language sql as $$
  select coalesce(array_agg(amount_bs order by stage), '{}') from public.referral_commissions where business_id = p_business and kind = 'bono'
$$;
create function pg_temp.id(p_name text) returns uuid language sql as $$ select id from public.businesses where slug = p_name $$;

select pg_temp.business(n) from unnest(array['bono-caja', 'bono-fundador', 'bono-fuerte', 'bono-anual', 'bono-viejo', 'bono-comision', 'bono-puesta', 'bono-puesta-caja']) n;

-- Caja, precio normal.
select pg_temp.pay(pg_temp.id('bono-caja'));
select is(pg_temp.bonus(pg_temp.id('bono-caja')), array[60], 'Primer pago: parte 1');
select is((select referral_free_month_at from public.businesses where slug = 'bono-caja'), null, 'En el primer pago mensual no hay mes gratis');
select is((select round(extract(epoch from payable_at - created_at) / 86400)::int from public.referral_commissions
  where business_id = pg_temp.id('bono-caja')), 15, 'La parte se libera a los 15 días');
select pg_temp.pay(pg_temp.id('bono-caja'));
select is(pg_temp.bonus(pg_temp.id('bono-caja')), array[60, 90], 'Segundo pago: parte 2');
select is((select referral_free_month_at from public.businesses where slug = 'bono-caja'), private.today(), 'El mes gratis llega en el segundo pago');
select pg_temp.pay(pg_temp.id('bono-caja'));
select is(pg_temp.bonus(pg_temp.id('bono-caja')), array[60, 90], 'Tercer pago: nada');
select pg_temp.pay(pg_temp.id('bono-caja'));
select is(pg_temp.bonus(pg_temp.id('bono-caja')), array[60, 90, 100], 'Cuarto pago: parte 3');

-- Precio fundador y redondeo.
select pg_temp.pay(pg_temp.id('bono-fundador'), 'Negocio', 'mensual', 0.3) from generate_series(1, 4);
select is(pg_temp.bonus(pg_temp.id('bono-fundador')), array[43, 65, 72], 'Caja fundador: 180 en partes');
select pg_temp.pay(pg_temp.id('bono-fuerte'), 'Pro', 'mensual', 0.3) from generate_series(1, 4);
select is(pg_temp.bonus(pg_temp.id('bono-fuerte')), array[78, 117, 129], 'Caja Fuerte fundador: la última parte absorbe el redondeo');

-- Anual: las tres juntas y el mes gratis en el primer pago.
select pg_temp.pay(pg_temp.id('bono-anual'), 'Negocio', 'anual');
select is(pg_temp.bonus(pg_temp.id('bono-anual')), array[60, 90, 100], 'El primer pago anual da las tres partes');
select is((select referral_free_month_at from public.businesses where slug = 'bono-anual'), private.today(), 'Anual: mes gratis en el primer pago');

-- Lo de antes no genera partes.
insert into public.referral_commissions (affiliate_id, business_id, business_name, charge_bs, kind, stage, amount_bs, payable_at)
values ('10000000-0000-4000-b000-000000000001', pg_temp.id('bono-viejo'), 'bono-viejo', 177, 'bono', 0, 250, now());
select pg_temp.pay(pg_temp.id('bono-viejo'));
select is(pg_temp.bonus(pg_temp.id('bono-viejo')), array[250], 'Un bono completo de antes no genera partes');
update public.businesses set referral_no_bonus = true where slug = 'bono-comision';
select pg_temp.pay(pg_temp.id('bono-comision'));
select is(pg_temp.bonus(pg_temp.id('bono-comision')), '{}'::int[], 'Quien ya dio comisión % no genera partes');

-- Puesta en marcha.
create function pg_temp.setups(p_name text) returns bigint language sql as $$
  select count(*) from public.referral_commissions where business_id = pg_temp.id(p_name) and kind = 'puesta' and amount_bs = 80
$$;
select private.confirm_referral_setup(pg_temp.id('bono-puesta'));
select pg_temp.pay(pg_temp.id('bono-puesta'), 'Pro');
select is(pg_temp.setups('bono-puesta'), 0::bigint, 'Con un mes pagado todavía no se paga la puesta');
select pg_temp.pay(pg_temp.id('bono-puesta'), 'Pro');
select pg_temp.pay(pg_temp.id('bono-puesta'), 'Pro');
select private.confirm_referral_setup(pg_temp.id('bono-puesta'));
select is(pg_temp.setups('bono-puesta'), 1::bigint, 'La puesta se paga una sola vez, con el segundo mes');
select private.confirm_referral_setup(pg_temp.id('bono-fuerte'));
select is(pg_temp.setups('bono-fuerte'), 1::bigint, 'Confirmada después del segundo pago, sale al confirmar');
select pg_temp.pay(pg_temp.id('bono-puesta-caja')) from generate_series(1, 2);
select private.confirm_referral_setup(pg_temp.id('bono-puesta-caja'));
select is(pg_temp.setups('bono-puesta-caja'), 0::bigint, 'En Caja no se paga la puesta');

-- Borrar negocios deja las filas sin negocio ni cobro, sin chocar entre sí.
select lives_ok($$ delete from public.businesses where slug in ('bono-caja', 'bono-fundador') $$, 'Se pueden borrar dos negocios referidos');

select * from finish();
rollback;
