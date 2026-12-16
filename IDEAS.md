# Afiliados: bono en tres partes, cobrado antes y atado a que el negocio se quede
 
Especificación para cambiar cuándo y cómo cobra el afiliado, sin subir lo que cuesta cada negocio referido.
Rama base: `dev` (commit `4d9d2cf`, 16 de diciembre de 2026). Tipo de cambio de referencia: **Bs 11,78 por US$**. Sin NIT (`tax_rate = 0`).
Reemplaza la parte de bonos de `claude/planes-libreta-caja-caja-fuerte.md` (punto 3.6).
 
## 1. El problema
 
Hoy (`20261209210629_planes_libreta_caja_fuerte.sql`, `private.activate_plan_charge`):
 
- El referido tiene **60 días de prueba** (`referral_trial_days`).
- El bono completo sale en el **segundo pago** (o en el primero si es anual).
- Fuera del programa fundador, el referido suma **un mes gratis en su primer pago**, lo que empuja el segundo pago un mes más.
- Cada bono queda **retenido 30 días** y se paga una vez al mes desde **Bs 100**.
 
| Caso (Caja, pago mensual) | El afiliado ve su primera plata |
|---|---|
| Con precio fundador | ~día 120 |
| Sin precio fundador | ~día 150 |
 
Y hay un segundo problema, del lado de Caja Simple: si el negocio paga dos meses y se va, Caja Simple cobró Bs 354 y pagó Bs 250 de bono. **Te quedan Bs 104 por un negocio que ya no está.**
 
## 2. La idea
 
1. **El mismo bono total**, partido en tres: una parte en el primer mes pagado, otra en el segundo, y la última cuando el negocio llegue a **4 meses pagados**.
2. **Cada parte es menor que lo que el negocio ya pagó** en ese momento: Caja Simple nunca adelanta plata que no cobró, y nadie gana armando negocios falsos.
3. **Menos espera:** prueba de 30 días para todos, retención de 15 días, pago cada 15 días y desde Bs 40.
4. **La última parte (40 %) depende de que el negocio se quede.** Así el afiliado tiene motivo para acompañar al negocio después de venderle, y Caja Simple no paga el bono entero por un negocio que se va al segundo mes.
 
## 3. Montos
 
### 3.1 Partes del bono
 
| Parte | Cuándo se gana | % del bono |
|---|---|---|
| 1 | El negocio completa **1 mes pagado** (su primer pago) | **24 %** |
| 2 | El negocio completa **2 meses pagados** | **36 %** |
| 3 | El negocio completa **4 meses pagados** | **40 %** |
 
Un pago anual cuenta 12 meses: las tres partes salen juntas con ese pago.
 
| Plan del cobro | Bono total | Parte 1 | Parte 2 | Parte 3 |
|---|---|---|---|---|
| Caja, precio normal | Bs 250 | **Bs 60** | **Bs 90** | **Bs 100** |
| Caja, precio fundador (× 0,72) | Bs 180 | **Bs 43** | **Bs 65** | **Bs 72** |
| Caja Fuerte, precio normal | Bs 450 | **Bs 108** | **Bs 162** | **Bs 180** |
| Caja Fuerte, precio fundador (× 0,72) | Bs 324 | **Bs 78** | **Bs 117** | **Bs 129** (*) |
 
(*) La última parte se calcula como el total menos las dos anteriores, para que no se pierda ni sobre un boliviano por redondeo (ver 5.3).
 
Los totales **no cambian** respecto de hoy (`referral_bonus_by_plan` y `referral_founder_factor` se mantienen).
 
### 3.2 Qué gana cada uno
 
Lo que queda por negocio después del bono, sin contar costos fijos (Vercel, Supabase, Upstash). Caja Fuerte ya descuenta ~US$ 3,50 al mes de IA.
 
**Caja, precio normal (Bs 177 al mes):**
 
| El negocio se va después de… | Cobrado | Afiliado hoy | Te queda hoy | Afiliado con esto | Te queda con esto |
|---|---|---|---|---|---|
| 1 pago | 177 | 0 | 177 | **60** | **117** |
| 2 pagos | 354 | 250 | 104 | **150** | **204** |
| 4 pagos | 708 | 250 | 458 | **250** | **458** |
| 12 pagos | 2.124 | 250 | 1.874 | **250** | **1.874** |
 
**Caja, precio fundador (Bs 124 al mes):**
 
| Se va después de… | Cobrado | Afiliado hoy | Te queda hoy | Afiliado con esto | Te queda con esto |
|---|---|---|---|---|---|
| 1 pago | 124 | 0 | 124 | **43** | **81** |
| 2 pagos | 248 | 180 | 68 | **108** | **140** |
| 4 pagos | 496 | 180 | 316 | **180** | **316** |
 
**Caja Fuerte (normal ~Bs 300 netos al mes; fundador ~Bs 198):**
 
| Se va después de… | Te queda hoy (normal / fundador) | Te queda con esto (normal / fundador) |
|---|---|---|
| 1 pago | 300 / 198 | **192 / 120** |
| 2 pagos | 150 / 72 | **330 / 201** |
| 4 pagos | 750 / 468 | **750 / 468** |
 
**Lectura:**
 
- Al **afiliado** le llega plata desde el primer pago, y a los 2 meses ya cobró el 60 % del bono. Hoy, en ese punto, no cobró nada.
- A **Caja Simple** en Caja nunca le queda menos del ~55 % de lo cobrado; en Caja Fuerte, contando la IA, baja a ~48 % (normal) y ~42 % (fundador) tras 2 pagos. El peor caso de hoy (el negocio que paga 2 meses y se va) mejora del 29 % al 58 % en Caja.
- Al **negocio** no le cuesta nada más: el bono sale de lo que ya paga.
- Si el negocio se queda 4 meses o más, **todos quedan exactamente igual que hoy**.
 
### 3.3 Calendario
 
Caja con pago mensual, contando desde que el negocio crea su cuenta:
 
| Momento | Hoy, fundador | Hoy, sin fundador | **Con esto** |
|---|---|---|---|
| Termina la prueba / primer pago | día 60 | día 60 | **día 30** |
| Parte 1 se puede cobrar | — | — | **día 45** |
| Segundo pago | día 90 | día 120 | **día 60** |
| Parte 2 (o el bono entero hoy) se puede cobrar | día 120 | día 150 | **día 75** |
| Parte 3 se puede cobrar | — | — | **día 135** (fundador) / **día 165** (sin fundador, por el mes gratis) |
 
## 4. Reglas
 
### 4.1 Lo que recibe el referido
 
| Beneficio | Hoy | Con esto |
|---|---|---|
| Prueba de Caja | 60 días | **30 días** (como todos) |
| Precio fundador asegurado (hasta 30 cupos en total) | Sí | **Sí, sin cambios** |
| Mes gratis (solo si ya no hay precio fundador) | En el primer pago | **En el segundo pago** (o en el primero si es anual) |
| Puesta en marcha por el afiliado | Sí | **Sí** (ver 4.4) |
 
- Los 60 días eran el atraso más grande. Mientras dure el programa fundador, lo que más pesa para el referido es el **precio fundador asegurado**, no la prueba más larga.
- El mes gratis se sigue dando completo; solo se mueve para que el primer y el segundo pago queden a un mes de distancia.
 
### 4.2 Cuándo se gana cada parte
 
- Se cuentan los **meses pagados** del negocio: cada cobro mensual pagado suma 1, cada anual suma 12. **El mes gratis y la prueba no suman.**
- Al activar un cobro (`activate_plan_charge`), se crean **todas las partes cuyo umbral se alcanzó y que todavía no existen** para ese negocio. Así:
  - Un pago anual crea las tres partes juntas.
  - Si por algún motivo faltó una parte, el pago siguiente la pone al día.
- **Cada parte usa el plan y el descuento del cobro que la crea**: si el negocio paga Caja y después pasa a Caja Fuerte, la parte 3 se calcula sobre Caja Fuerte.
- Una parte por negocio y por número de parte (índice único).
- Si el negocio cambia de dueño o de afiliado, no cambia nada: `referred_by` del negocio no se toca (como hoy).
 
### 4.3 Retención y pago al afiliado
 
| | Hoy | Con esto |
|---|---|---|
| Retención por parte | 30 días | **15 días** |
| Frecuencia de pago | Una vez al mes | **Dos veces al mes** (días 1 y 16) |
| Mínimo para pagar | Bs 100 | **Bs 40** |
 
- Los pagos de los negocios los verificas tú a mano (QR o transferencia), así que casi no hay pagos que se reviertan: 15 días alcanzan para detectar un error.
- Con Bs 40 de mínimo, un afiliado con **un solo** negocio en Caja ya cobra la parte 1, también con precio fundador (Bs 43).
- Los días de 3.3 son cuando la plata **se libera**; con pagos los días 1 y 16, la transferencia llega hasta 16 días después.
- Si alguna vez se anula un cobro ya activado, las partes **no pagadas** creadas por ese cobro se anulan también (ver 5.5).
 
### 4.4 Puesta en marcha: la plata del día cero
 
- En **Caja**, el afiliado le deja la app lista al negocio (productos, turnos, equipo, mesas y estaciones si es restaurante) y **se la cobra directamente al negocio**. Caja Simple publica un **precio de referencia de Bs 120** para que sea parejo entre afiliados y el negocio sepa qué esperar.
- Es la única plata que el afiliado puede ver **el mismo día** que instala, y no le cuesta nada a Caja Simple.
- En **Caja Fuerte** la puesta en marcha va incluida. Ver pregunta abierta 9.1.
 
### 4.5 Cupos fundador: sin cambios
 
- Siguen **20 cupos para cualquiera** (`founder_slots`) y **30 en total para referidos** (`referral_founder_slots`). O sea, 10 exclusivos para referidos.
- El descuento fundador (30 %) y el factor del bono (0,72) son **casi iguales**: el bono baja en la misma proporción que lo que paga el negocio. Por eso el bono en partes es justo también con precio fundador.
- Con prueba de 30 días, los referidos ocupan su cupo fundador **un mes antes** que hoy. Es lo esperado: el cupo se ocupa con el primer pago, como siempre.
- La parte 3 (mes 4) siempre cae dentro del año fundador, así que las tres partes de un negocio fundador usan el factor 0,72.
 
## 5. Cambios en la base de datos
 
Una migración nueva, por ejemplo `supabase/migrations/2026121XXXXXXX_referral_bonus_stages.sql`.
 
### 5.1 `billing_settings`
 
```sql
alter table public.billing_settings
  add column referral_bonus_stages jsonb not null
    default '[{"stage": 1, "months": 1, "share": 0.24}, {"stage": 2, "months": 2, "share": 0.36}, {"stage": 3, "months": 4, "share": 0.40}]'
    check (jsonb_typeof(referral_bonus_stages) = 'array'),
  add column referral_payout_min_bs integer not null default 40 check (referral_payout_min_bs >= 0);
 
comment on column public.billing_settings.referral_bonus_stages is
  'Partes del bono del afiliado: cada una se gana cuando el negocio llega a `months` meses pagados y vale `share` del bono del plan. Las shares suman 1.';
 
update public.billing_settings set referral_trial_days = 30, referral_hold_days = 15;
alter table public.billing_settings
  alter column referral_trial_days set default 30,
  alter column referral_hold_days set default 15;
```
 
- Validar en la migración (o con un trigger) que las `share` sumen 1 y que `months` sea creciente.
- `referral_bonus_by_plan` (`{"Negocio": 250, "Pro": 450}`) y `referral_founder_factor` (0,72) **no cambian**.
 
### 5.2 `referral_commissions`
 
```sql
alter table public.referral_commissions add column stage smallint check (stage between 0 and 9);
-- Los bonos completos de antes quedan como parte 0: un negocio con parte 0 no genera partes nuevas.
update public.referral_commissions set stage = 0 where kind = 'bono';
alter table public.referral_commissions add constraint referral_commissions_stage_kind
  check ((kind = 'bono') = (stage is not null));
 
drop index public.referral_commissions_one_bonus_idx;
create unique index referral_commissions_bonus_stage_idx
  on public.referral_commissions (business_id, stage) where kind = 'bono';
 
-- Un mismo cobro puede crear varias partes. Sin «nulls not distinct»: charge_id queda en null al borrar un negocio y
-- esas filas chocarían entre sí.
alter table public.referral_commissions drop constraint referral_commissions_charge_kind_key;
create unique index referral_commissions_commission_idx on public.referral_commissions (charge_id) where kind = 'comision';
```
 
- Agregar `void_reason text` y `voided_at timestamptz` si se implementa 5.5.
 
### 5.3 Meses pagados
 
```sql
create function private.paid_months(p_business uuid) returns integer
language sql stable set search_path = '' as $$
  select coalesce(sum(case c.period when 'mensual' then 1 else 12 end), 0)::integer
  from public.plan_charges c
  where c.business_id = p_business and c.paid_at is not null
$$;
```
 
### 5.4 `private.activate_plan_charge`
 
Reescribir con `create or replace` partiendo de la versión de `20261209210629_planes_libreta_caja_fuerte.sql`. Cambian dos bloques.
 
**Mes gratis del referido** (hoy, en el primer pago sin descuento):
 
- **Mensual:** se suma en el **segundo pago** del negocio (`v_paid_months_before = 1`) si ese cobro no tiene descuento fundador.
- **Anual:** se suma en el **primer pago**, como hoy (13 meses).
- Un solo mes gratis por negocio: guardar `businesses.referral_free_month_at date` (nuevo) y no darlo si ya está puesto.
 
**Bono** (hoy, una fila en el segundo pago):
 
```sql
-- v_months_before: private.paid_months(v_business.id) antes de marcar este cobro pagado.
-- v_months_after:  v_months_before + (1 si mensual, 12 si anual).
if v_affiliate.id is not null
   and not exists (select 1 from public.referral_commissions r
                   where r.business_id = v_business.id and r.kind = 'bono' and r.stage = 0) then
  v_total := coalesce((v_settings.referral_bonus_by_plan ->> v_charge.plan::text)::numeric, 0)
             * case when v_charge.discount > 0 and coalesce(v_charge.discount_reason, 'fundador') = 'fundador'
                    then v_settings.referral_founder_factor else 1 end;
  for v_stage in select * from jsonb_to_recordset(v_settings.referral_bonus_stages)
                   as s(stage smallint, months integer, share numeric) order by s.stage loop
    continue when v_months_after < v_stage.months;
    -- Última parte: el total menos lo ya calculado para las anteriores, para que sumen exacto.
    v_amount := case when v_stage.stage = (select max((e ->> 'stage')::smallint) from jsonb_array_elements(v_settings.referral_bonus_stages) e)
                     then round(v_total) - (select coalesce(sum(round(v_total * (e ->> 'share')::numeric)), 0)
                                            from jsonb_array_elements(v_settings.referral_bonus_stages) e
                                            where (e ->> 'stage')::smallint < v_stage.stage)
                     else round(v_total * v_stage.share) end;
    insert into public.referral_commissions (affiliate_id, charge_id, business_id, business_name, charge_bs, kind, stage, amount_bs, payable_at)
    values (v_affiliate.id, v_charge.id, v_business.id, v_business.name, v_charge.amount_bs, 'bono', v_stage.stage, v_amount,
            now() + make_interval(days => v_settings.referral_hold_days))
    on conflict (business_id, stage) where kind = 'bono' do nothing;
  end loop;
end if;
```
 
- La comisión % opcional (`affiliates.rate > 0`) **no cambia**.
- El cálculo de la última parte usa el plan y el descuento del cobro que la crea. Si las partes salieron con planes distintos, el total puede no ser redondo: es correcto, porque cada parte sigue al plan que el negocio pagaba en ese momento.
 
### 5.5 Anular un cobro (si existe o cuando exista)
 
Si se agrega una función para anular un cobro ya activado: las filas de `referral_commissions` de ese `charge_id` con `paid_out_at is null` se marcan `voided_at = now()` con motivo, y dejan de sumar en los totales del afiliado. Lo ya pagado no se toca.
 
### 5.6 Pago al afiliado
 
- La consulta de la doc pasa a usar `billing_settings.referral_payout_min_bs` (40); `private.pay_commissions` no tiene mínimo.
- La consulta de quién está listo para cobrar excluye las filas anuladas.
 
### 5.7 Tests (`supabase/tests/`, como `salon.test.sql`)
 
`referral_bonus_stages.test.sql`:
 
- Referido en Caja, mensual, precio normal: pago 1 → parte 1 de Bs 60; pago 2 → parte 2 de Bs 90; pago 3 → nada; pago 4 → parte 3 de Bs 100. Total Bs 250.
- Igual con precio fundador: 43 + 65 + 72 = 180.
- Caja Fuerte fundador: 78 + 117 + 129 = 324 (la última ajusta el redondeo).
- Primer pago anual: las tres partes juntas, con el mismo `charge_id`.
- Negocio con un bono viejo (parte 0): no genera partes nuevas.
- Negocio sin afiliado activo: no genera nada.
- Mes gratis: mensual sin fundador lo suma en el segundo pago; anual en el primero; nunca dos veces.
- `payable_at` = activación + 15 días.
 
## 6. Cambios en la app
 
### 6.1 Datos
 
- `src/data/billing.ts` › `referralPerks`: devolver también las partes (`stages: { stage, months, share }[]`), los montos por parte para Caja y Caja Fuerte, normal y fundador, `holdDays` y `payoutMinBs`, leídos de `billing_settings`.
- `src/data/plans.ts`:
  - `bonusStages(total, stages)`: misma cuenta que la base, con la última parte como resto. Test de paridad en `plans.test.ts` con los cuatro casos de 3.1.
  - `referralOffer`: el mes gratis dice «en tu segundo pago»; la prueba sale de `trialDays` (ahora 30).
 
### 6.2 `/app/cuenta/afiliado`
 
- **Portada:** «Bs 250 por negocio» sigue igual. Debajo: «Bs 60 desde su primer pago».
- **Cómo ganas** (reemplaza los textos de las líneas ~232 y ~264): una línea de tiempo de tres pasos:
  1. «Paga su primer mes → **Bs 60**»
  2. «Paga su segundo mes → **Bs 90**»
  3. «Cumple 4 meses pagados → **Bs 100**»
 
  con Caja Fuerte y precio fundador debajo, en letra chica.
- **«En camino» (nuevo):** una fila por negocio referido, con:
  - Nombre, plan y estado: «En prueba, le quedan 12 días», «1 mes pagado», «Se fue a Libreta».
  - **Lo que viene:** «Bs 90 cuando pague su segundo mes».
  - **Lo ganado** de ese negocio y lo que falta para el total.
 
  Necesita una función `public.affiliate_pipeline()` (`affiliate_referrals()` ya existe: son los contadores) (`security definer`, solo para el afiliado logueado) que devuelva nombre del negocio, plan, `plan_until`, si está en prueba, meses pagados y partes creadas. Sin datos de ventas del negocio: solo lo necesario para el bono.
- **Tu saldo:** «Retenido · 15 días desde el pago del cliente». `PAYOUT_MIN` sale de `referralPerks` (40), no fijo en 100. «Te pagamos los días 1 y 16, desde Bs 40».
- **Condiciones:** actualizar retención, mínimo, frecuencia y la regla de los 4 meses. Agregar el precio de referencia de la puesta en marcha (Bs 120).
 
### 6.3 Otras pantallas
 
- `/r/[codigo]` y `AffiliateInvite`: el texto de `referralOffer` (30 días de prueba; mes gratis en el segundo pago).
- `/app/[negocio]/plan`: si el negocio es referido, «Tu mes gratis se suma en tu segundo pago»; `freeMonths` y `paidUntil()` usan la misma regla que la base.
- Ayuda y preguntas frecuentes del afiliado.
 
## 7. Qué pasa con lo que ya existe
 
- **Bonos ya creados** (completos, de Bs 120/60 o Bs 250/180): quedan como parte 0 y se pagan igual. Ese negocio ya no genera partes.
- **Negocios referidos que ya pagaron una vez y todavía no tienen bono:** con su próximo pago llegan a 2 meses y se crean **las partes 1 y 2 juntas**. Nadie pierde.
- **Pruebas de 60 días en curso:** se respetan hasta su fecha. Los 30 días aplican a pruebas que se activen desde el deploy.
- **Referidos que ya recibieron el mes gratis en su primer pago:** `referral_free_month_at` se completa en la migración para ellos, así no lo reciben dos veces.
- **Afiliados activos:** avisarles por WhatsApp antes del deploy con la tabla de 3.1 y el calendario de 3.3. El mensaje clave: «cobras antes, el total es el mismo».
 
## 8. Orden de implementación
 
1. Migración: columnas, índices, `paid_months`, `activate_plan_charge`, datos viejos (parte 0 y `referral_free_month_at`).
2. Tests de la base (5.7) y de paridad en `plans.test.ts`.
3. `referralPerks`, `bonusStages`, `referralOffer`.
4. `affiliate_referrals()` y la sección «En camino».
5. Textos de afiliado, `/r/[codigo]`, Plan y ayuda.
6. `docs/planes-de-suscripcion.md` › Afiliados: reemplazar las secciones de bono, lo que recibe el referido y pago al afiliado.
7. Versión: entra en la **1.0.0** pendiente (cambia reglas del programa, no cómo se usa la app). Nota en `src/content/novedades/` para afiliados.
8. Aplicar la migración en producción antes del deploy de Vercel. Hacer un cobro de prueba mensual de un negocio referido y revisar que aparezca la parte 1 con `payable_at` a 15 días.
 
## 9. Preguntas abiertas
 
1. **Puesta en marcha en Caja Fuerte (decidido).** Caja Simple paga **Bs 80 con la parte 2**: se confirma con el dueño y se marca con `private.confirm_referral_setup(negocio)`. En el peor caso con ese pago (2 meses) quedan ~Bs 252 (normal) y ~Bs 121 (fundador).
2. **¿30 días de prueba también para referidos, o 45?** Con 45 el referido siente que gana algo más, y el afiliado espera 15 días más. Este documento asume 30.
3. **¿La parte 3 a los 4 meses o a los 3?** A los 3 el afiliado cobra un mes antes, y en Caja a Caja Simple le quedan Bs 281 si el negocio se va justo después (en vez de Bs 458 a los 4). Este documento asume 4.
4. **Pago dos veces al mes:** confirmar que te da el tiempo para hacer las transferencias a mano. Si no, una vez al mes con mínimo de Bs 40 sigue siendo mejor que hoy (el mínimo quedó en Bs 40).
 