-- Afiliados: un bono único por negocio en vez del 30 % durante 12 meses. Se gana cuando el negocio referido hace su
-- segundo pago (o el primero, si es anual): así no cuentan los negocios que entran solo para el bono y se van.
-- Bs 120 si paga precio normal; Bs 60 si paga precio fundador (paga la mitad). El % recurrente queda por afiliado
-- (affiliates.rate, ahora 0): un administrador puede subirlo con SQL. Ver docs/planes-de-suscripcion.md › Afiliados.

alter table public.billing_settings
  add column referral_bonus_bs integer not null default 120 check (referral_bonus_bs >= 0),
  add column referral_founder_bonus_bs integer not null default 60 check (referral_founder_bonus_bs >= 0);
comment on column public.billing_settings.referral_bonus_bs is 'Bono único del afiliado por un negocio referido que paga precio normal, en su segundo pago (o el primero si es anual).';
comment on column public.billing_settings.referral_founder_bonus_bs is 'Bono único del afiliado cuando ese pago tiene precio fundador.';

-- Todos al modelo nuevo: sin % recurrente. Las comisiones ya creadas se pagan igual.
alter table public.affiliates drop constraint affiliates_rate_check;
alter table public.affiliates alter column rate set default 0,
  add constraint affiliates_rate_check check (rate >= 0 and rate <= 0.5);
update public.affiliates set rate = 0;

-- Un bono es una fila más, sin % ni meses. Un cobro puede dar bono y comisión; un negocio, un solo bono.
alter table public.referral_commissions
  add column kind text not null default 'comision' check (kind in ('comision', 'bono')),
  alter column rate drop not null,
  alter column months drop not null,
  add constraint referral_commissions_kind_fields check (kind = 'bono' or (rate is not null and months is not null)),
  drop constraint referral_commissions_charge_id_key,
  add constraint referral_commissions_charge_kind_key unique (charge_id, kind);
create unique index referral_commissions_one_bonus_idx on public.referral_commissions (business_id) where kind = 'bono';

-- Igual que en 20261125182042_referral_founder_and_free_month.sql, más: la comisión % solo si el afiliado tiene
-- rate > 0, y el bono del afiliado en el segundo pago del negocio (o el primero, si es anual).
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
  v_paid_before boolean;
begin
  select * into v_charge from public.plan_charges c where c.id = p_charge for update;
  if v_charge.id is null then
    raise exception 'No existe el cobro %.', p_charge;
  end if;
  if v_charge.paid_at is not null then
    raise exception 'El cobro % ya se marcó pagado el %.', p_charge, v_charge.paid_at;
  end if;
  select * into v_business from public.businesses b where b.id = v_charge.business_id for update;
  v_paid_before := exists (select 1 from public.plan_charges c where c.business_id = v_business.id and c.paid_at is not null);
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
  -- Referido sin precio fundador: su primer pago suma referral_free_months meses gratis (un mes paga dos; un año, trece).
  if v_business.referred_by is not null and v_charge.discount = 0 and v_settings.referral_free_months > 0 and not v_paid_before then
    update public.businesses set plan_until = (plan_until + make_interval(months => v_settings.referral_free_months))::date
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
    -- Bono: en el segundo pago, o en el primero si es anual. Uno por negocio (índice único parcial).
    if v_paid_before or v_charge.period = 'anual' then
      insert into public.referral_commissions (affiliate_id, charge_id, business_id, business_name, charge_bs, kind, amount_bs, payable_at)
      values (v_affiliate.id, v_charge.id, v_business.id, v_business.name, v_charge.amount_bs, 'bono',
              case when v_charge.discount > 0 and coalesce(v_charge.discount_reason, 'fundador') = 'fundador'
                then v_settings.referral_founder_bonus_bs else v_settings.referral_bonus_bs end,
              now() + make_interval(days => v_settings.referral_hold_days))
      on conflict (business_id) where kind = 'bono' do nothing;
    end if;
  end if;

  update public.plan_charges set paid_at = now() where id = p_charge;
end;
$$;
revoke execute on function private.activate_plan_charge(uuid) from public, anon, authenticated;
