-- Afiliados: el mismo bono por negocio, en tres partes (al 1.º, 2.º y 4.º mes pagado), para que el afiliado cobre antes
-- y el último 40 % dependa de que el negocio se quede. Además: prueba de 30 días también para referidos, mes gratis en
-- el segundo pago, retención de 15 días, pago desde Bs 40 y Bs 80 por la puesta en marcha de un Caja Fuerte.
-- Ver IDEAS.md y docs/planes-de-suscripcion.md › Afiliados.

-- Las partes: meses crecientes, números de parte 1, 2, 3… y shares que suman 1.
create function private.valid_bonus_stages(p jsonb) returns boolean
language sql immutable set search_path = '' as $$
  select coalesce(jsonb_typeof(p) = 'array'
    and sum((e.v ->> 'share')::numeric) = 1
    and bool_and((e.v ->> 'stage')::integer = e.n and (e.v ->> 'share')::numeric > 0
      and (e.v ->> 'months')::integer > coalesce((p -> (e.n::integer - 2) ->> 'months')::integer * (e.n > 1)::integer, 0)), false)
  from jsonb_array_elements(p) with ordinality e (v, n)
$$;
revoke execute on function private.valid_bonus_stages(jsonb) from public, anon, authenticated;

alter table public.billing_settings
  add column referral_bonus_stages jsonb not null
    default '[{"stage": 1, "months": 1, "share": 0.24}, {"stage": 2, "months": 2, "share": 0.36}, {"stage": 3, "months": 4, "share": 0.40}]'
    check (private.valid_bonus_stages(referral_bonus_stages)),
  add column referral_payout_min_bs integer not null default 40 check (referral_payout_min_bs >= 0),
  add column referral_setup_bs integer not null default 80 check (referral_setup_bs >= 0);
comment on column public.billing_settings.referral_bonus_stages is
  'Partes del bono del afiliado: cada una se gana cuando el negocio llega a `months` meses pagados y vale `share` del bono del plan. Las shares suman 1.';
comment on column public.billing_settings.referral_bonus_by_plan is 'Bono total del afiliado (Bs) por negocio, según el plan del cobro que crea cada parte.';
comment on column public.billing_settings.referral_payout_min_bs is 'Desde cuánto se le paga al afiliado (días 1 y 16).';
comment on column public.billing_settings.referral_setup_bs is 'Pago al afiliado por dejar la app lista a un negocio en Caja Fuerte, junto con la segunda parte.';

update public.billing_settings set referral_trial_days = 30, referral_hold_days = 15;
alter table public.billing_settings
  alter column referral_trial_days set default 30,
  alter column referral_hold_days set default 15;

-- Sin grant de escritura: solo las funciones de la base las tocan.
alter table public.businesses
  add column referral_free_month_at date,
  add column referral_setup_at timestamptz,
  add column referral_no_bonus boolean not null default false;
comment on column public.businesses.referral_free_month_at is 'Cuándo recibió el mes gratis de referido (uno por negocio).';
comment on column public.businesses.referral_setup_at is 'Cuándo se confirmó que el afiliado le dejó la app lista (private.confirm_referral_setup).';
comment on column public.businesses.referral_no_bonus is 'Ya le dio comisión % al afiliado antes del bono por partes: no genera partes.';

-- Hasta hoy el mes gratis se daba en el primer pago sin descuento.
update public.businesses b set referral_free_month_at = (f.paid_at at time zone 'America/La_Paz')::date
from (
  select distinct on (c.business_id) c.business_id, c.paid_at, c.discount
  from public.plan_charges c where c.paid_at is not null order by c.business_id, c.paid_at
) f
where f.business_id = b.id and b.referred_by is not null and f.discount = 0;

update public.businesses b set referral_no_bonus = true
where exists (select 1 from public.referral_commissions r where r.business_id = b.id and r.kind = 'comision');

alter table public.referral_commissions add column stage smallint check (stage between 0 and 9);
comment on column public.referral_commissions.stage is 'Parte del bono (1 a 3). 0: bono completo, de antes de las partes.';
update public.referral_commissions set stage = 0 where kind = 'bono';
alter table public.referral_commissions
  drop constraint referral_commissions_kind_check,
  add constraint referral_commissions_kind_check check (kind in ('comision', 'bono', 'puesta')),
  drop constraint referral_commissions_kind_fields,
  add constraint referral_commissions_kind_fields check (kind <> 'comision' or (rate is not null and months is not null)),
  add constraint referral_commissions_stage_kind check ((kind = 'bono') = (stage is not null)),
  drop constraint referral_commissions_charge_kind_key;

-- Índices parciales: charge_id y business_id quedan en null al borrar un negocio y esas filas no deben chocar.
drop index public.referral_commissions_one_bonus_idx;
create unique index referral_commissions_bonus_stage_idx on public.referral_commissions (business_id, stage) where kind = 'bono';
create unique index referral_commissions_setup_idx on public.referral_commissions (business_id) where kind = 'puesta';
create unique index referral_commissions_commission_idx on public.referral_commissions (charge_id) where kind = 'comision';
create index referral_commissions_charge_idx on public.referral_commissions (charge_id);

-- Meses pagados de un negocio: cada cobro mensual suma 1 y cada anual, 12. La prueba y el mes gratis no suman.
create function private.paid_months(p_business uuid) returns integer
language sql stable set search_path = '' as $$
  select coalesce(sum(case c.period when 'mensual' then 1 else 12 end), 0)::integer
  from public.plan_charges c
  where c.business_id = p_business and c.paid_at is not null
$$;
revoke execute on function private.paid_months(uuid) from public, anon, authenticated;

-- La puesta en marcha se paga una vez, cuando está confirmada, el negocio lleva 2 meses pagados y paga Caja Fuerte.
create function private.add_referral_setup(p_charge uuid) returns void
language sql security definer set search_path = ''
as $$
  insert into public.referral_commissions (affiliate_id, charge_id, business_id, business_name, charge_bs, kind, amount_bs, payable_at)
  select a.id, c.id, b.id, b.name, c.amount_bs, 'puesta', s.referral_setup_bs, now() + make_interval(days => s.referral_hold_days)
  from public.plan_charges c
  join public.businesses b on b.id = c.business_id
  join public.affiliates a on a.id = b.referred_by and a.active
  cross join public.billing_settings s
  where c.id = p_charge and c.plan = 'Pro' and b.referral_setup_at is not null
    and private.paid_months(b.id) >= 2 and s.referral_setup_bs > 0
  on conflict (business_id) where kind = 'puesta' do nothing
$$;
revoke execute on function private.add_referral_setup(uuid) from public, anon, authenticated;

-- Solo un administrador, con SQL, después de confirmarlo con el dueño del negocio.
create function private.confirm_referral_setup(p_business uuid) returns void
language plpgsql security definer set search_path = ''
as $$
begin
  update public.businesses set referral_setup_at = coalesce(referral_setup_at, now())
  where id = p_business and referred_by is not null;
  if not found then
    raise exception 'El negocio % no existe o no llegó con el enlace de un afiliado.', p_business;
  end if;
  perform private.add_referral_setup(
    (select c.id from public.plan_charges c where c.business_id = p_business and c.paid_at is not null
     order by c.paid_at desc, c.created_at desc limit 1));
end;
$$;
revoke execute on function private.confirm_referral_setup(uuid) from public, anon, authenticated;

-- Igual que en 20261209210629_planes_libreta_caja_fuerte.sql, salvo el mes gratis (en el segundo pago), el bono (por
-- partes) y la puesta en marcha.
create or replace function private.activate_plan_charge(p_charge uuid) returns void
language plpgsql security definer set search_path = ''
as $$
declare
  v_charge public.plan_charges;
  v_business public.businesses;
  v_settings public.billing_settings;
  v_affiliate public.affiliates;
  v_start date;
  v_first date;
  v_months smallint;
  v_charges_before integer;
  v_months_after integer;
  v_total numeric;
  v_stage record;
begin
  select * into v_charge from public.plan_charges c where c.id = p_charge for update;
  if v_charge.id is null then
    raise exception 'No existe el cobro %.', p_charge;
  end if;
  if v_charge.paid_at is not null then
    raise exception 'El cobro % ya se marcó pagado el %.', p_charge, v_charge.paid_at;
  end if;
  select * into v_business from public.businesses b where b.id = v_charge.business_id for update;
  select count(*) into v_charges_before from public.plan_charges c where c.business_id = v_business.id and c.paid_at is not null;
  v_months_after := private.paid_months(v_business.id) + case v_charge.period when 'mensual' then 1 else 12 end;
  -- Pagar el mismo plan antes de que venza (también durante la prueba) suma desde el día siguiente al vencimiento.
  v_start := case
    when v_business.plan = v_charge.plan and v_business.plan_until >= private.today() then v_business.plan_until + 1
    else private.today()
  end;

  update public.businesses
  set plan = v_charge.plan,
      plan_until = (v_start + case v_charge.period when 'mensual' then interval '1 month' else interval '1 year' end)::date - 1,
      trial = false
  where id = v_charge.business_id;
  -- El primer pago con precio fundador ocupa el cupo (desde hoy cuenta su año). El de recomendación, no.
  if v_charge.discount > 0 and coalesce(v_charge.discount_reason, 'fundador') = 'fundador' and v_business.founder_since is null then
    update public.businesses set founder_since = private.today() where id = v_charge.business_id;
  end if;
  select * into v_settings from public.billing_settings;
  -- Referido que nunca tuvo descuento: en su segundo pago (o en el primero, si es anual), meses gratis. Una sola vez.
  if v_business.referred_by is not null and v_business.referral_free_month_at is null and v_settings.referral_free_months > 0
     and v_charge.discount = 0 and (v_charges_before = 1 or (v_charges_before = 0 and v_charge.period = 'anual'))
     and not exists (select 1 from public.plan_charges c
                     where c.business_id = v_business.id and c.paid_at is not null and c.discount > 0) then
    update public.businesses
    set plan_until = (plan_until + make_interval(months => v_settings.referral_free_months))::date,
        referral_free_month_at = private.today()
    where id = v_business.id;
  end if;

  select * into v_affiliate from public.affiliates a where a.id = v_business.referred_by and a.active;
  if v_affiliate.id is not null then
    -- Comisión % (si el afiliado tiene): la ventana empieza el día del primer pago del negocio (este, si es el primero).
    if v_affiliate.rate > 0 then
      select coalesce(min((c.paid_at at time zone 'America/La_Paz')::date), private.today()) into v_first
      from public.plan_charges c where c.business_id = v_business.id and c.paid_at is not null;
      v_months := private.commission_months(v_charge.period, private.today(),
        (v_first + make_interval(months => v_settings.referral_months))::date);
      if v_months > 0 then
        insert into public.referral_commissions (affiliate_id, charge_id, business_id, business_name, charge_bs, rate, months, amount_bs, payable_at)
        values (v_affiliate.id, v_charge.id, v_business.id, v_business.name, v_charge.amount_bs, v_affiliate.rate, v_months,
                round(v_charge.amount_bs * v_affiliate.rate * v_months / case v_charge.period when 'mensual' then 1 else 12 end),
                now() + make_interval(days => v_settings.referral_hold_days));
      end if;
    end if;
    -- Bono: se crean todas las partes alcanzadas que falten, con el plan y el descuento de este cobro.
    v_total := round(coalesce((v_settings.referral_bonus_by_plan ->> v_charge.plan::text)::numeric, 0)
      * case when v_charge.discount > 0 and coalesce(v_charge.discount_reason, 'fundador') = 'fundador'
          then v_settings.referral_founder_factor else 1 end);
    if v_total > 0 and not v_business.referral_no_bonus
       and not exists (select 1 from public.referral_commissions r
                       where r.business_id = v_business.id and r.kind = 'bono' and r.stage = 0) then
      for v_stage in
        -- La última parte es el total menos las anteriores: así suman exacto pese al redondeo.
        select s.stage, s.months,
          case when s.stage = max(s.stage) over ()
            then v_total - coalesce(sum(round(v_total * s.share)) over (order by s.stage rows between unbounded preceding and 1 preceding), 0)
            else round(v_total * s.share) end as amount
        from jsonb_to_recordset(v_settings.referral_bonus_stages) as s (stage smallint, months integer, share numeric)
        order by s.stage
      loop
        continue when v_months_after < v_stage.months;
        insert into public.referral_commissions (affiliate_id, charge_id, business_id, business_name, charge_bs, kind, stage, amount_bs, payable_at)
        values (v_affiliate.id, v_charge.id, v_business.id, v_business.name, v_charge.amount_bs, 'bono', v_stage.stage, v_stage.amount,
                now() + make_interval(days => v_settings.referral_hold_days))
        on conflict (business_id, stage) where kind = 'bono' do nothing;
      end loop;
    end if;
  end if;

  update public.plan_charges set paid_at = now() where id = p_charge;
  perform private.add_referral_setup(p_charge);
end;
$$;
revoke execute on function private.activate_plan_charge(uuid) from public, anon, authenticated;

-- «En camino»: cada negocio que trajo el afiliado, solo con lo necesario para su bono (nada de sus ventas).
create function public.affiliate_pipeline()
returns table (business_id uuid, name text, plan public.plan, plan_until date, trial boolean, months integer,
  founder boolean, setup boolean, closed boolean)
language sql stable security definer set search_path = ''
as $$
  select b.id, b.name, private.effective_plan(b.id), b.plan_until, b.trial and b.plan_until >= private.today(),
    private.paid_months(b.id),
    b.founder_since is not null or (private.paid_months(b.id) = 0 and s.founder_active
      and (select count(*) from public.businesses f where f.founder_since is not null) < s.referral_founder_slots),
    b.referral_setup_at is not null,
    -- Sin partes por venir: bono completo de antes, o ya dio comisión %.
    b.referral_no_bonus or exists (select 1 from public.referral_commissions r
      where r.business_id = b.id and r.kind = 'bono' and r.stage = 0)
  from public.businesses b cross join public.billing_settings s
  where b.referred_by = (select auth.uid()) and private.mfa_ok()
  order by b.created_at desc
$$;
revoke execute on function public.affiliate_pipeline() from public, anon;
grant execute on function public.affiliate_pipeline() to authenticated;

-- La invitación (/r/<código>) se ve sin sesión: sus condiciones son públicas. Antes anon solo podía leer tax_rate.
grant select (referral_free_months, referral_trial_days, referral_bonus_by_plan, referral_founder_factor,
  referral_bonus_stages, referral_hold_days, referral_payout_min_bs, referral_setup_bs) on public.billing_settings to anon;
