# Caja Simple: planes de suscripción

Oct 29, 2026 · @miguel teran

## Recomendación

**Lo que se paga es trabajar con otras personas.** El plan gratis, **Libreta**, es para quien atiende solo su negocio, y se paga cuando el negocio suma empleados: turnos, cuadre por persona y quién vendió qué. Ventas, gastos y stock quedan gratis, para que Libreta sea útil de verdad y funcione como vitrina. Los empleados nunca pagan: paga el negocio.

El plan es **de cada negocio**: quien tiene dos negocios paga cada uno por separado, y trabajar como empleado en un negocio ajeno nunca cuesta.

El precio se fija **en dólares** y el cliente paga **en bolivianos**: el sistema convierte con el tipo de cambio del día. **Mientras no haya NIT, no se suman impuestos** (ver abajo).

## Estructura

Tres planes. En la base los ids son `Gratis`, `Negocio` y `Pro` (enum `public.plan`); en la interfaz, siempre el nombre de `planLabel` (`src/data/plans.ts`). `Sucursales` ya no se vende: sus negocios pasaron a Caja con sus sucursales como extras, y el valor queda en el enum por el historial de cobros (migración `20261209210629_planes_libreta_caja_fuerte.sql`).

| Plan (id) | Para quién | Mensual (US$) | Anual (US$, 2 meses gratis) | Con 5 % de impuesto (Bs, TC 11,78) |
| --- | --- | --- | --- | --- |
| Libreta (`Gratis`) | El dueño que atiende solo | 0 | — | 0 |
| Caja (`Negocio`) | El que ya tiene empleados | 15 | 150 | 186 |
| Caja Fuerte (`Pro`) | El que creció y vende por WhatsApp | 29 | 290 | 360 |

Complementos de los planes pagos: **sucursal extra** (cada local además del primero) US$ 9 al mes o 90 al año (Bs 112 con 5 %), en Caja y Caja Fuerte; **100 conversaciones de WhatsApp extra** (solo Caja Fuerte) US$ 6, todavía no se venden.

| | Libreta | Caja | Caja Fuerte |
| --- | --- | --- | --- |
| Equipo (la dueña no cuenta) | solo la dueña | hasta 3 por negocio | sin límite |
| Locales | 1 | 1 + sucursales extra | 1 + sucursales extra |
| Ventas, gastos, stock, cierre del día, datos para facturar | sí | sí | sí |
| Productos | hasta 150 | sin límite | sin límite |
| Turnos y cuadre por persona, reportes, exportar, promociones, importar y combos | no | sí | sí |
| Historial a la vista | 90 días | completo | completo |
| Ideas con IA (3 por día) | no | no | sí |
| Asistente de WhatsApp (300 conversaciones al mes) | no | no | cuando exista |
| Meseros aparte del equipo de caja (restaurantes) | — | hasta 5 | sin límite |
| Mapa de mesas y pantallas de cocina | no (cuentas sin mesa) | sí | sí |
| Puesta en marcha | no | con costo | incluida |
| Soporte | ayuda en la app | ayuda en la app | prioritario |

En Libreta la dueña opera la caja sin agregarse como empleada: abre cualquier turno de su sucursal a cualquier hora, vende y cierra (`private.owner_runs_cash`, migración `20261209210235_libreta_owner_runs_cash.sql`). En Caja y Caja Fuerte sigue la regla de `20261121134957_owner_does_not_operate_cash.sql`.

## Precio en bolivianos

El sistema calcula el total en bolivianos al generar cada cobro: precio en dólares por el tipo de cambio oficial del BCB del día, redondeado al boliviano.

### Sin NIT (hoy): sin impuestos

Todavía no hay inscripción ante el SIN ni NIT, así que **no se cobran ni se mencionan impuestos**: cobrar «impuestos» que no se declaran ni se facturan se puede leer como un engaño. `billing_settings.tax_rate = 0` (`20261112120000_no_tax_and_founder_annual.sql`) y el total es la cuenta que el cliente puede rehacer con su calculadora:

```latex
\text{Total (Bs)} = \operatorname{redondear}\left( \text{Precio (US\$)} \times \text{TC} \right)
```

Ejemplo con el tipo de cambio de Bs 11,78:

| Concepto | US$ | Bs |
| --- | --- | --- |
| Caja, mensual | 15 | 177 (176,70) |
| Sucursal extra, mensual | 9 | 106 (106,02) |
| Caja con 3 locales, mensual | 33 | 389 (388,74) |
| Caja Fuerte, mensual | 29 | 342 (341,62) |
| Caja, anual | 150 | 1.767 |

La página del cobro muestra el desglose: «US$ 15 × Bs 11,78 = Bs 176,70 · Total Bs 177 (redondeado al boliviano)». La app no dice «impuestos» en ningún lado mientras la tasa sea 0.

### Al inscribirse: con impuestos

Cuando haya NIT y se sepa el régimen, se cambia `tax_rate` con una migración (`update public.billing_settings set tax_rate = …`):

- **SIETE-RG:** `0.05`. Caja quedaría en Bs 186 y Caja Fuerte en Bs 360 (TC 11,78). Para cubrir además la comisión de Libélula (≈ 2,5 %), `0.075`.
- **Régimen General:** `0.16` (IVA 13% + IT 3%, sobre el total facturado). Por eso se divide entre (1 − tasa) en vez de multiplicar por (1 + tasa): después de impuestos queda limpio el precio en dólares.

```latex
\text{Total (Bs)} = \operatorname{redondear}\left( \frac{\text{Precio (US\$)} \times \text{TC}}{1 - \text{tasa}} \right)
```

Con tasa mayor que 0, la app vuelve sola a mostrar «+ impuestos» en los precios y, en el cobro, la línea «Impuestos sobre el total: Bs …» (con 0,05 y TC 11,78: 176,70 + 9,30 → Bs 186). Confirmar la tasa con un contador.

- La factura (cuando la haya) y el cobro por QR van siempre en bolivianos. El dólar es solo la referencia del precio.
- El monto en Bs queda fijo desde que se genera el cobro hasta que vence (por ejemplo, 3 días). Si vence sin pagarse, se recalcula con el tipo de cambio nuevo.
- La app muestra los dos valores: "US$ 15 al mes · hoy Bs 177".
- Si ese día no se puede obtener el tipo de cambio, se usa el último disponible y se registra cuál fue.
- La tasa de 0,16 es configurable y hay que confirmarla con un contador según el régimen ante el SIN. No incluye la comisión de la pasarela de pago.

## Criterios detrás

- **Se paga por trabajar con otros.** Controlar a otros (turnos, cuadre por persona, quién vendió qué) es el valor de Caja Simple; quien trabaja solo no lo necesita y quien paga sueldos sí. Con Bs 64 por negocio hacían falta ~150 negocios pagando para vivir de la app; con este modelo, unos 40.
- **No limitar la cantidad de ventas.** Un tope de "X ventas al mes" castiga al negocio justo cuando le va bien y anima a no registrar todo.
- **Libreta es útil de verdad:** ventas, gastos, stock y cierre del día son gratis, con 150 productos y 90 días de historial.
- **Prueba de 30 días de Caja** (la misma para quien llega con el enlace de un afiliado). Todo negocio nace en Libreta; la dueña activa la prueba cuando quiera, desde la página Plan (una sola prueba por persona). Después baja a Libreta sin borrar nada.
- **Precio anclado en dólares.** Vercel, Supabase y Upstash se pagan en dólares. Con el precio en US$, una devaluación del boliviano no se come el margen. El precio en dólares se revisa una vez al año.
- **Plan anual con 2 meses gratis.** Da caja por adelantado y reduce cancelaciones.
- **Precio fundador.** Los primeros 20 negocios pagan 30 % menos durante el primer año a cambio de opiniones. No es de por vida, porque un descuento permanente ata el ingreso aunque suban los costos.

## Cobros en Bolivia

Muchos negocios pequeños pagan por QR bancario y pocos tienen tarjeta para cobros automáticos. Al principio conviene cobrar por QR, mensual o anual, y activar el plan a mano o de forma semiautomática, en vez de montar Stripe desde el primer día.

Con QR no hay cobro automático, así que hacen falta recordatorios antes de que venza el plan.

En la app (`/app/<negocio>/plan`) el único método es el **QR bancario** de monto abierto (BCP), con el monto ya convertido a bolivianos con impuestos. El QR del BCP vive en `public/pagos/`: `qr.jpg` es el original (póster completo), `qr-codigo.webp` el recorte de la tarjeta que se muestra en la página del cobro y `qr-descarga.jpg` la copia liviana para descargar (los dos salen de `qr.jpg` con sharp). Si `billing_settings.qr_image_url` tiene otra imagen, se usa esa para todo. **El QR actual vence el 07/11/2028.** Cada cobro tiene su página, `/app/<negocio>/cobro/<id>`: para qué negocio es, el monto, el QR y los pasos (pagar, enviar el comprobante por WhatsApp, activación y avisos de vencimiento). La base todavía acepta transferencia y tarjeta (`plan_charges.method`), pero la página no las ofrece.

## Complemento: Asistente de WhatsApp

Va en Caja Fuerte (300 conversaciones al mes, cuando exista; 100 más por US$ 6). Hoy vale hasta `businesses.assistant_until` y el admin lo activa a mano; todavía no se limita por plan. Tiene que cubrir los tokens del modelo y los mensajes que Meta cobra: las respuestas dentro de la ventana de 24 h son gratis hasta 1.000 por número al mes, y las plantillas `utility` se pagan. Detalle técnico en `docs/modelo-de-datos.md` › Asistente de WhatsApp.

## Límites en la app

La base de datos aplica los límites (migraciones `supabase/migrations/20261031012616_plan_limits.sql`, `20261108170000_free_plan_limits.sql`, `20261108190000_promotions.sql` y `20261209210629_planes_libreta_caja_fuerte.sql`). `planLimits`, en `src/data/plans.ts`, solo los muestra y tiene que coincidir con ella. Ese mismo archivo repite, para mostrarlos, los precios en dólares sin impuestos de `private.plan_usd`. No se guarda ningún precio fijo en bolivianos: se calcula al mostrarlo y al cobrar.

**Una función de pago nueva** (checklist, para que ningún negocio en Libreta la use):

1. **En la base**, un trigger o una función que la corte con `private.effective_plan(business_id) = 'Gratis'`, nunca con `businesses.plan`: un plan vencido sigue diciendo «Negocio» hasta que `plan_daily` corre a las 8:00. Lo que ya existe y se sigue viendo después de bajar a Gratis (promociones, combos, stock) no deja de existir: deja de aplicarse o de cambiar.
2. **En la Action**, si algo no pasa por la base (como importar), `limitsOf()` de `src/actions/shared.ts`, que ya usa el plan efectivo.
3. **En la página**, `planLimits[business.plan]` con el `business` de la sesión (`src/data/session.ts` ya lo pasa a Gratis al vencer): solo para mostrar o esconder, nunca como única barrera.
4. **El plan, su vencimiento, la prueba y el cupo de fundador** (`plan`, `plan_until`, `trial`, `founder_since`) solo los escriben funciones de la base (`start_trial`, `activate_plan_charge`, `plan_daily`): nadie tiene permiso de UPDATE ni de INSERT sobre esas columnas. No los agregues a ningún `grant`.
5. `planLimits` y `plans.test.ts`: la nueva clave y un test que compare con la migración.

| Límite | Libreta | Caja | Caja Fuerte | Dónde se aplica |
| --- | --- | --- | --- | --- |
| Personas en el equipo (la dueña no cuenta) | 0 | 3 | sin tope | trigger `employees_check_limit` (`private.employee_cap`, `private.team_size`) al invitar o sumar; sobre el tope (bajó de plan), `check_shift_schedule` no deja abrir turno al equipo |
| Meseros (`handles_cash = false`; no cuentan en el equipo) | 0 | 5 | sin tope | trigger `employees_check_limit`; `planLimits.waiters` |
| Mesas, estaciones y vinculación de pantallas | no | sí | sí | triggers y funciones de `20261213120200` con `private.effective_plan` |
| Sucursales por negocio | 1 | sin tope (cada extra se cobra) | sin tope (cada extra se cobra) | trigger `branches_check_limit` |
| Historial de ventas, gastos y cierres a la vista | últimos 90 días | completo | completo | RLS (`private.history_start`) |
| Reportes por día, semana y mes; exportar | no | sí | sí | solo en la app (`planLimits.reports`): RLS ya filtra los datos |
| Ideas para vender más con IA (Resumen del negocio), 3 por día | no | no | sí | `ai_ideas_quota` (solo `Pro`); la página lo esconde con `planLimits.ai` |
| Productos en el catálogo | 150 | sin tope | sin tope | trigger `products_check_limit` |
| Control de stock | sí | sí | sí | — (antes de 1.0.0 era de los pagos: `inventory_freeze_stock` ya no existe) |
| Combos nuevos | no (los que había se siguen vendiendo) | sí | sí | trigger `product_components_check` |
| Promociones con descuento | no (la sección no aparece y `/promociones` lleva a `/plan`; las que había quedan guardadas, no se aplican y vuelven al pagar) | sí | sí | trigger `promotions_check_plan`; `promo_discount` devuelve 0 en Libreta |
| Importar o pegar productos de una planilla | no | sí | sí | Action `importProducts` (la base no distingue un alta de una importación; el tope de 150 sí lo aplica) |

- **Prueba de 30 días, opcional.** El negocio nace en Gratis. En `/app/[negocio]/plan` la dueña ve «Probar 30 días gratis» si `public.trial_offer(negocio)` devuelve los días (es dueña, el negocio está en Gratis y la persona no la usó); la Action `startTrial` llama a `public.start_trial`, que pone el plan Caja (`Negocio`) con `plan_until` a 30 días (hoy incluido) y `businesses.trial = true` (migración `20261128020000_trial_opt_in.sql`; antes la daba sola el trigger `businesses_start_trial` al crear el primer negocio). Una vez por persona: `private.trials` guarda quién ya la usó (también a quien empezó en Gratis antes de que existiera la prueba), y no se le ofrece otra en ningún negocio (`20261110014550_trial_once_per_person.sql`). `plan_daily` avisa a 7, 3 y 1 día («tu prueba termina…») y al vencer lo pasa a Gratis. Un pago la termina (`activate_plan_charge` pone `trial = false`; pagar Negocio durante la prueba suma desde el día siguiente al vencimiento). **La prueba no ocupa cupo de fundador**: el cupo solo lo da un pago real.
- Una persona puede tener los negocios que quiera: cada uno paga su propio plan (migración `20261108130000_charge_by_branches_unlimited_businesses.sql`).
- **Cobro:** la dueña elige Caja o Caja Fuerte y los locales; `create_plan_charge(…, p_plan)` cobra `plan_usd(plan, período, locales − 1)` y nunca menos locales de los que ya tiene.
- **Al bajar de plan no se borra nada.** Las sucursales que sobran siguen funcionando, pero no se pueden agregar otras. El historial de más de 90 días se oculta y vuelve a aparecer al pagar. Los productos de más de 150 siguen ahí, pero no se agregan otros. Las personas del equipo de más siguen en Empleados, pero nadie del equipo abre turno hasta que el negocio pague o quite a quien sobra (se aplica de inmediato, sin aviso previo).

### Activar un plan tras el pago

La dueña ve el uso de su plan en `/app/<negocio>/configuracion` y los planes con sus precios en `/app/<negocio>/plan`. Ahí genera el **cobro**: elige cuántos locales paga (nunca menos de los que tiene; 1 = Negocio, más = Sucursales) y mensual o anual, ve el total al instante, y ve el monto en bolivianos con impuestos, fijo hasta que vence, con su código y el QR para pagar. No puede cambiar de plan ella misma. Con un plan pago vigente, pagar el mismo es **renovarlo** («Renovar», «Generar QR para renovar»): se suma desde el día siguiente al vencimiento. Pasar a otro plan empieza hoy y la página avisa que los días que quedan no se suman. La fecha la calcula `paidUntil()` (`src/data/plans.ts`), igual que `activate_plan_charge`.

Cómo funciona por dentro (migración `20261104150000_plan_charges.sql`):

- **Tipo de cambio:** un cron trae cada día el oficial del BCB desde `apibcb.cucu.bo` (el BCB no tiene API) y lo guarda en `public.exchange_rates`. Corre a las 06:15 y a las 12:15 de Bolivia. Si un día falla, se usa el último disponible, y cada cobro guarda cuál usó (`rate_date`).
- **Precio:** `private.plan_usd` tiene los precios en dólares; `src/data/plans.ts` los repite para mostrarlos (`plans.test.ts` avisa si dejan de coincidir). `private.bs_total` aplica la fórmula de arriba.
- **Cobro:** `public.create_plan_charge` calcula el monto con el tipo de cambio y la tasa del momento y lo guarda en `public.plan_charges`. Si ya hay uno vigente igual, devuelve ese, así el monto no cambia hasta que vence.

Al ver el pago, un administrador lo activa con SQL usando el código del cobro (los primeros 8 caracteres del id). Esto marca el cobro como pagado, pone el plan y extiende `plan_until` un mes o un año:

```sh
pnpm dlx supabase db query --db-url "$DB_URL" "select id, amount_bs, created_at from public.plan_charges where id::text ilike 'a1b2c3d4%';"
pnpm dlx supabase db query --db-url "$DB_URL" "select private.activate_plan_charge('<id del cobro>');"
```

La tasa de impuestos, los días que dura un cobro y los datos para pagar (imagen del QR, cuenta para transferir y el texto para la tarjeta) están en `public.billing_settings`, una sola fila que se edita con SQL:

```sh
pnpm dlx supabase db query --db-url "$DB_URL" "update public.billing_settings set qr_image_url = 'https://…/qr.png', bank_details = E'Banco …\nCuenta …\nTitular …';"
```

El botón «Ya pagué: enviar comprobante» lleva a `PUBLIC_UPGRADE_URL`. Con un enlace de WhatsApp (`https://wa.me/591…`), el mensaje va ya escrito con el negocio, el monto y el código del cobro. Si la variable no está definida, se usa el WhatsApp de cobros, +591 67677457 (`src/data/plans.ts`).

### Precio fundador

Los primeros **20 negocios que pagan** tienen **30 % de descuento durante 12 meses** desde su primer pago (migración `20261108140000_founder_promo.sql`; 50 % hasta la versión 1.0.0). Aplica a Caja y Caja Fuerte con sus sucursales extra, no a las conversaciones extra. Quien llega con el enlace de un afiliado lo tiene asegurado aunque se acaben esos 20, hasta **30 fundadores en total** (`referral_founder_slots`; ver › Afiliados). Con TC 11,78 y 5 %: Caja a Bs 130 y Caja Fuerte a Bs 252 al mes.

- **Cupo:** lo ocupa el negocio al activarse su primer cobro con descuento (`activate_plan_charge` pone `businesses.founder_since`). Un cobro generado y sin pagar no ocupa cupo.
- **Cobro:** `create_plan_charge` aplica el descuento si el negocio ya es fundador y está dentro de sus 12 meses, o si todavía quedan cupos. Lo guarda en `plan_charges.discount`, y `usd` ya va con descuento.
- **Plan anual:** el descuento cubre solo los meses de fundador que le quedan al negocio (los empezados cuentan enteros), guardados en `plan_charges.discount_months`: `usd = anual × (1 − descuento × meses / 12)`. Quien paga el año de Caja en su mes 11 lleva 2 meses al 30 % y 10 a precio normal (150 × (1 − 0,3 × 2/12) = US$ 142,50). Un fundador nuevo (su período empieza al pagar) lleva los 12. `founderMonthsLeft` y `discounted` en `src/data/plans.ts` repiten la cuenta para mostrarla.
- **Caso borde:** si varios cobros con descuento se generan con el último cupo libre, todos se respetan al pagarse (el monto se mostró fijo). Puede pasarse de 20 por uno o dos.
- **Barra:** `PromoBar` muestra los cupos reales de `public.founder_promo()` en `/`, `/planes` y en `/app` (solo a quien tiene un negocio propio en Libreta; ahí se puede ocultar). Sin cupos, o con la promo apagada, no aparece.
- **Configurar o apagar:** en `public.billing_settings` (`founder_active`, `founder_slots`, `referral_founder_slots`, `founder_discount`, `founder_months`):

```sh
pnpm dlx supabase db query --db-url "$DB_URL" "update public.billing_settings set founder_active = false;"
```

### Afiliados

Socios aprobados a mano recomiendan Caja Simple con su link y ganan un **bono por cada negocio que traen, en tres partes** (migraciones `20261112130000_affiliates.sql`, `20261209171341_referral_bonus.sql` y `20261216120000_referral_bonus_stages.sql`; especificación y números en `IDEAS.md`).

- **A quién buscar:** a quien ya visita decenas de tiendas por día: preventistas y distribuidores de bebidas, lácteos o abarrotes, y mayoristas. Uno que cierra 10 negocios en Caja en un mes se lleva Bs 2.500 en bonos sin cambiar su recorrido. El cliente que paga es el local fijo con al menos un empleado (tienda, almacén, restaurante, ropa americana, farmacia de barrio): el que siente «falta plata y no sé quién fue». El ambulante que atiende solo su puesto se queda en Libreta.
- **Alta:** solo con SQL, sobre una cuenta que ya existe. `rate` es un % recurrente opcional (0 por defecto; 0,10 = 10 %, tope 0,5) que se suma al bono, por ejemplo para un afiliado que trae volumen.

```sh
pnpm dlx supabase db query --db-url "$DB_URL" "insert into public.affiliates (id, code, payout_details) select id, 'preventista-juan', 'BCP 123…' from public.profiles where email = '…';"
```

- **Link:** `/r/<código>` (`src/pages/r/[codigo].astro`) abre una invitación: «Ana T. te invita» (`public.referral_invite`: nombre e inicial de un afiliado activo), lo que recibe y «Crear mi cuenta gratis». Sin sesión guarda la cookie `ref` por 60 días (no pisa una anterior) y `/auth/crear-cuenta` recuerda quién invitó; con sesión, muestra los beneficios y el botón **«Activar beneficio»** solo si la cuenta puede usarlo (`public.referral_claimable`: «si», «ya» o «no»). El botón llama a la Action `claimReferral`, que usa `claim_referral`; abrir la página no activa nada. Activarlo también deja referidos los negocios propios que ya creó (todos, porque no tiene pagos) y alarga su prueba vigente a `referral_trial_days` (migración `20261125224233_referral_claim_existing.sql`). Un código que no existe muestra «Este enlace ya no está activo» y no guarda nada. Al crear la cuenta (`signup.ts`, o `callback.ts` con Google o al confirmar el correo), `claimReferral` llama a `public.claim_referral`, que deja `profiles.referred_by` solo si la cuenta tiene menos de 7 días, no tiene referido, no es la del afiliado y nunca pagó un plan. Cada negocio que crea después (o ya creado, si activó el beneficio con el botón) copia `referred_by` (trigger `businesses_copy_referral`), así que una transferencia no cambia de afiliado.
- **Lo que recibe el referido** (migración `20261125182042_referral_founder_and_free_month.sql`; el texto que comparte el afiliado sale de `referralOffer` en `src/data/plans.ts`):
  - **Mientras dure el programa fundador:** precio fundador asegurado. `create_plan_charge` le da cupo hasta `referral_founder_slots` (30) fundadores en total; a uno directo, hasta `founder_slots` (20). Así quedan 20 cupos para cualquiera y 10 más solo para referidos. La barra lo dice cuando hay cookie `ref` (`SiteLayout`) o el negocio es referido (`Sidebar`, página de plan).
  - **Después:** un mes gratis. Si el negocio nunca tuvo descuento, `activate_plan_charge` le suma `referral_free_months` (1) meses en su **segundo pago** mensual, o en el primero si es anual (13 meses). Una sola vez (`businesses.referral_free_month_at`). No hay cobros de Bs 0.
  - **Prueba de 30 días** (`referral_trial_days`), la misma que todos.
  - **Puesta en marcha:** el afiliado le deja la app lista. En Caja se la cobra directo al negocio (precio de referencia: Bs 120). En Caja Fuerte va incluida para el negocio y Caja Simple le paga al afiliado Bs 80 (ver abajo).
  - Los cobros viejos con `discount_reason = 'referido'` (20 % en el primer pago) quedan en el historial.
- **Bono:** el total depende del plan (`referral_bonus_by_plan`: Bs 250 Caja, Bs 450 Caja Fuerte; con precio fundador × `referral_founder_factor` 0,72: Bs 180 y Bs 324) y se gana en tres partes (`referral_bonus_stages`): **24 %** con el primer mes pagado, **36 %** con el segundo y **40 %** al cumplir 4. Un anual cuenta 12 y da las tres. La prueba y el mes gratis no cuentan. `activate_plan_charge` crea las partes alcanzadas que falten (`kind = 'bono'`, `stage` 1 a 3), cada una con el plan y el descuento de ese cobro; la última es el total menos las anteriores. Caja: 60 + 90 + 100 (fundador 43 + 65 + 72); Caja Fuerte: 108 + 162 + 180 (fundador 78 + 117 + 129). Los bonos completos de antes quedan como `stage` 0 y los negocios que ya dieron comisión % llevan `referral_no_bonus`: ninguno genera partes.
  - **Por qué en partes:** el afiliado cobra desde el primer pago, cada parte es menor que lo que el negocio ya pagó y el 40 % final depende de que se quede.
- **Puesta en marcha en Caja Fuerte:** después de confirmarla con quien es titular del negocio, un administrador la marca con `select private.confirm_referral_setup('<id del negocio>');`. La fila `kind = 'puesta'` (`referral_setup_bs`, Bs 80) sale una sola vez, cuando además el negocio lleva 2 meses pagados y paga Caja Fuerte.
- **Comisión % (opcional):** solo si el afiliado tiene `rate > 0`. Una fila `kind = 'comision'` por cobro dentro de los `referral_months` (12) desde el **primer pago**: `round(amount_bs × rate × meses / meses_del_período)`. Mensual: 1 mes. Anual: los meses que quedan de la ventana (`private.commission_months`). Se calcula sobre lo cobrado en Bs, ya con descuento.
- **Pago al afiliado:** cada parte, puesta en marcha o comisión queda retenida `referral_hold_days` (15) días. Los días **1 y 16**, a quien tenga `referral_payout_min_bs` (Bs 40) o más por cobrar, se le paga por QR o transferencia y se marca:

```sh
pnpm dlx supabase db query --db-url "$DB_URL" "select a.code, sum(c.amount_bs) from public.referral_commissions c join public.affiliates a on a.id = c.affiliate_id where c.paid_out_at is null and c.payable_at <= now() group by 1 having sum(c.amount_bs) >= (select referral_payout_min_bs from public.billing_settings);"
pnpm dlx supabase db query --db-url "$DB_URL" "select private.pay_commissions('<id del afiliado>', 'QR 16/12');"
```

- **Dónde cobra:** el afiliado sube su QR en `/app/cuenta/afiliado` (`affiliates.payout_qr_path`, bucket privado `payout-qr`, carpeta con su id). Para pagarle, ábrelo en el panel de Supabase › Storage › `payout-qr`, revisa que el titular sea él y mira `payout_qr_updated_at`: si cambió hace poco, confírmalo por WhatsApp.
- **Lo que ve el afiliado:** `/app/cuenta/afiliado` (link, totales retenido / por cobrar / cobrado, las tres partes, «En camino» con cada negocio referido (`affiliate_pipeline()`), bonos y comisiones, y condiciones) y, en «Tu cuenta» (`/app/cuenta`), `AffiliateInvite`. Quien no es afiliado recibe 404.
- **Dar de baja:** `update public.affiliates set active = false where code = '…';`. Los negocios que ya trajo dejan de generar bono y comisión; lo ya creado se paga igual.
- Sin NIT, los bonos y comisiones salen como gasto personal: confirmarlo con el contador al inscribirse.

Pendiente: la factura electrónica.
