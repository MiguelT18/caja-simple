# Planes nuevos: Libreta, Caja y Caja Fuerte

Especificación para implementar los planes, precios y reglas de afiliados acordados el 9 de diciembre de 2026.
Rama base: `dev` (0.9.0). Tipo de cambio de referencia: **Bs 11,78 por US$** (BCB, 24 de noviembre de 2026).

## 1. Por qué cambiamos

- Con Bs 64 por negocio, vivir de Caja Simple (Bs 8.000 al mes) exigía unos **150 negocios pagando**. Con este modelo bastan **unos 40**.
- El valor de Caja Simple está en **controlar a otros**: turnos, cuadre por persona, quién vendió qué. Quien trabaja solo no lo necesita, y quien paga sueldos sí.
- Por eso, **el plan gratis es para quien trabaja solo**, y se paga cuando el negocio contrata empleados.
- Un precio más alto también motiva a los afiliados: el bono por negocio puede ser mayor.

## 2. Los planes

| Plan (nombre visible) | Id interno    | Para quién                         | Base mensual (US$) | Anual (US$, 2 meses gratis) | Con 5 % de impuesto (Bs) |
| --------------------- | ------------- | ---------------------------------- | ------------------ | --------------------------- | ------------------------ |
| **Libreta**           | `Gratis`      | El dueño que atiende solo          | 0                  | —                           | 0                        |
| **Caja**              | `Negocio`     | El que ya tiene empleados          | **15**             | **150**                     | **186**                  |
| **Caja Fuerte**       | `Pro` (nuevo) | El que creció y vende por WhatsApp | **29**             | **290**                     | **360**                  |

Complementos de cualquier plan pago:

| Complemento                                                 | Mensual (US$) | Anual (US$) | Con 5 % (Bs) |
| ----------------------------------------------------------- | ------------- | ----------- | ------------ |
| **Sucursal extra** (cada local además del primero)          | **9**         | **90**      | **112**      |
| **100 conversaciones de WhatsApp extra** (solo Caja Fuerte) | **6**         | —           | **74**       |

Montos en Bs: `round(usd × tipo_de_cambio ÷ (1 − tax_rate))`, como ya calcula `private.bs_total`.

### 2.1 Qué incluye cada plan

|                                           | Libreta           | Caja                          | Caja Fuerte                                   |
| ----------------------------------------- | ----------------- | ----------------------------- | --------------------------------------------- |
| Personas                                  | **Solo el dueño** | Dueño + **hasta 3 empleados** | Dueño + **empleados ilimitados**              |
| Locales                                   | 1                 | 1 + sucursales extra          | 1 + sucursales extra                          |
| Ventas, gastos, productos                 | Sí                | Sí                            | Sí                                            |
| Productos                                 | Hasta 150         | Ilimitados                    | Ilimitados                                    |
| Stock                                     | Sí (simple)       | Sí                            | Sí                                            |
| Cierre del día                            | Sí                | Sí                            | Sí                                            |
| Turnos y cuadre por persona               | No                | Sí                            | Sí                                            |
| Modo en vivo                              | No                | Sí                            | Sí                                            |
| Reportes por día, semana y mes; exportar  | No                | Sí                            | Sí                                            |
| Historial a la vista                      | 90 días           | Completo                      | Completo                                      |
| Promociones                               | No                | Sí                            | Sí                                            |
| Datos para facturar (Portal del SIN)      | Sí                | Sí                            | Sí                                            |
| Ideas con IA                              | No                | No                            | Sí (3 por día)                                |
| Asistente de WhatsApp                     | No                | No                            | Sí, 300 conversaciones al mes (cuando exista) |
| Puesta en marcha (configuración asistida) | No                | Con costo                     | **Incluida**                                  |
| Soporte                                   | Ayuda en la app   | Ayuda en la app               | Prioritario                                   |

**Regla de oro:** lo que se paga es **trabajar con otras personas**. Ventas, gastos y stock quedan gratis para que el plan Libreta sea útil de verdad y funcione como vitrina.

## 3. Cambios en la base de datos

Una migración nueva, por ejemplo `supabase/migrations/2026121XXXXXXX_planes_libreta_caja_fuerte.sql`.

### 3.1 Plan nuevo y plan Sucursales

- Agregar el valor `Pro` al enum: `alter type public.plan add value 'Pro';` (en su propia migración o antes de usarlo, porque Postgres no deja usar un valor nuevo de enum en la misma transacción).
- **`Sucursales` deja de venderse.** Las sucursales pasan a ser un complemento de Caja y Caja Fuerte.
  - Los negocios que hoy estén en `Sucursales` pasan a `Negocio`, conservando sus sucursales (se cobran como extras desde el próximo cobro).
  - `create_plan_charge` rechaza `Sucursales` para cobros nuevos. El valor queda en el enum para no romper el historial de `plan_charges`.
- Los nombres visibles se resuelven en la app con un mapa de etiquetas (`Gratis` → Libreta, `Negocio` → Caja, `Pro` → Caja Fuerte). No se renombran los valores del enum: hay decenas de funciones que los usan como texto.

### 3.2 Precios

Reemplazar `private.plan_usd` (hoy en `20261104150000_plan_charges.sql`):

```sql
create or replace function private.plan_usd(p_plan public.plan, p_period public.plan_period, p_extra integer)
returns numeric language sql immutable set search_path = '' as $$
  select case p_plan
    when 'Negocio' then case p_period when 'mensual' then 15 + 9 * p_extra else 150 + 90 * p_extra end
    when 'Pro'     then case p_period when 'mensual' then 29 + 9 * p_extra else 290 + 90 * p_extra end
  end
$$;
```

`p_extra` = sucursales además de la primera. Revisar que `create_plan_charge` calcule `p_extra` igual para Caja y Caja Fuerte (hoy solo lo hace para `Sucursales`).

### 3.3 Límites por plan

| Límite                  | Dónde                                                                                           | Libreta | Caja                           | Caja Fuerte                    |
| ----------------------- | ----------------------------------------------------------------------------------------------- | ------- | ------------------------------ | ------------------------------ |
| Empleados por negocio   | **Trigger nuevo** `employees_check_limit` en `public.employees` (antes de insertar o reactivar) | 0       | 3                              | sin tope                       |
| Invitaciones pendientes | Mismo control al crear la invitación                                                            | 0       | hasta completar 3              | sin tope                       |
| Sucursales              | `branches_check_limit` (ya existe)                                                              | 1       | sin tope (cada extra se cobra) | sin tope (cada extra se cobra) |
| Historial               | `private.history_start`                                                                         | 90 días | completo                       | completo                       |
| Productos               | `products_check_limit` (ya existe)                                                              | 150     | sin tope                       | sin tope                       |
| Ideas con IA            | `ai_ideas_quota`                                                                                | no      | no                             | 3 por día                      |

- Al bajar de plan **no se borra nada**: los empleados de más quedan, pero **no pueden abrir turno** hasta que el negocio vuelva a pagar o deje solo los permitidos. El dueño elige a quién mantener activo.
- Mensajes de error en español y sin género, como los demás límites.

### 3.4 Precio fundador

- `founder_discount`: de 0,50 a **0,30** (30 % el primer año).
- `founder_slots`: se mantiene en **20**; `referral_founder_slots` en **30**.
- Aplica a Caja y a Caja Fuerte. No aplica a las conversaciones extra.
- Con 30 %: Caja ≈ Bs 130 y Caja Fuerte ≈ Bs 252 el primer año (con 5 % de impuesto).

### 3.5 Impuestos

- Hoy `tax_rate = 0` (sin NIT).
- Con NIT en el SIETE-RG: `update public.billing_settings set tax_rate = 0.05;`
- Si se cobra con Libélula y se quiere cubrir su comisión (≈ 2,5 %): `tax_rate = 0.075`.
- No requiere cambiar código: `private.bs_total` ya divide entre `(1 − tax_rate)`.

### 3.6 Afiliados

Hoy (migración `20261209171341_referral_bonus.sql`): bono único de **Bs 120** (o **Bs 60** con precio fundador) en el segundo pago del negocio.

Con precios más altos, el bono pasa a depender del plan:

| Negocio referido paga        | Bono único del afiliado |
| ---------------------------- | ----------------------- |
| Caja, precio normal          | **Bs 250**              |
| Caja, precio fundador        | **Bs 180**              |
| Caja Fuerte, precio normal   | **Bs 450**              |
| Caja Fuerte, precio fundador | **Bs 324**              |

Implementación sugerida: reemplazar `referral_bonus_bs` y `referral_founder_bonus_bs` por una tabla o columnas por plan (`referral_bonus_bs jsonb`, por ejemplo `{"Negocio": 250, "Pro": 450}`), y aplicar el mismo factor de fundador (0,72) para el precio fundador. Se sigue pagando en el **segundo pago** (o el primero si es anual), retenido 30 días y desde Bs 100.

- Opcional: **puesta en marcha** que el afiliado cobra directamente al negocio (sugerido Bs 100 a 150) en el plan Caja. En Caja Fuerte va incluida y la hace el afiliado o Caja Simple.
- `affiliates.rate` sigue en 0 (sin % recurrente). Se puede subir a mano para un afiliado puntual.

## 4. Cambios en la app

### 4.1 Datos y lógica

- `src/data/plans.ts`
  - `planUsd`: Caja `{ mensual: 15, anual: 150 }`, Caja Fuerte `{ mensual: 29, anual: 290 }`, sucursal extra `{ mensual: 9, anual: 90 }`.
  - `planLimits`: agregar `employees` (0 / 3 / null) y `ai` (false / false / true); quitar `Sucursales`; agregar `Pro`.
  - Mapa de nombres visibles: `planLabel = { Gratis: "Libreta", Negocio: "Caja", Pro: "Caja Fuerte" }`. Usarlo en **todos** los textos: no escribir "Negocio" o "Gratis" a mano en la interfaz.
  - `PlanName` incluye `Pro`.
- `plans.test.ts`: que `planUsd` coincida con `private.plan_usd` para los tres planes, mensual y anual, con 0, 1 y 3 sucursales extra.
- Tipos de Supabase regenerados (`database.types.ts`) después de la migración.

### 4.2 Pantallas

- **`/planes` (público) y la landing:** tres tarjetas (Libreta, Caja, Caja Fuerte), con "US$ X + impuestos · hoy Bs Y". Debajo, los complementos. Destacar Caja como "el más elegido".
  - Texto de Libreta: "Para quien atiende solo su negocio. Gratis, sin vencimiento."
  - Texto de Caja: "Cuando ya tienes empleados: turnos, cuadre por persona y la caja en vivo desde tu celular."
  - Texto de Caja Fuerte: "Para crecer: tu asistente responde por WhatsApp e ideas con IA para vender más. Te dejamos todo configurado."
- **`/app/[negocio]/plan`:** las mismas tarjetas, el uso actual (empleados 2 de 3, sucursales, conversaciones) y el botón para mejorar.
- **Invitar empleados en Libreta:** en vez de un error, una tarjeta que explique el beneficio: _"Agrega a tu empleado para saber quién vendió cada cosa y cuadrar cada turno. Desde Bs 186 al mes."_, con botón a Plan.
- **Afiliados (`AffiliateInvite` y `/r/[codigo]`):** el beneficio y el bono que corresponden a cada plan.
- **Ayuda y preguntas frecuentes:** actualizar los nombres de los planes.

### 4.3 Libreta necesita que el dueño pueda vender

Hoy **el dueño no opera la caja** (`owner_does_not_operate_cash`): solo los empleados abren turno y venden. En Libreta no hay empleados, así que **el dueño tiene que poder vender y cerrar el día**.

Opciones:

1. **Recomendada:** en Libreta, el dueño puede abrir un "día" (un turno propio sin horario) y vender. En Caja y Caja Fuerte se mantiene la regla actual, o se vuelve configurable.
2. Que el dueño se agregue a sí mismo como empleado. Es confuso y no lo recomiendo.

Este punto es el cambio más grande del documento. Conviene hacerlo y probarlo antes de cambiar los límites.

## 5. Versión y novedades

- Según `AGENTS.md`, cambiar cómo funcionan los planes que ya existían es un cambio **mayor**. Propuesta: usarlo como **1.0.0**, la versión de lanzamiento con los planes definitivos.
- Una nota en `src/content/novedades/` (`para: dueña`, `tipo: nuevo`, `version: 1.0.0`) con los planes nuevos, qué cambia para quien ya los usa y el precio fundador.
- Avisar a los negocios que hoy prueban el plan Negocio o Sucursales: pasan a Caja con sus sucursales, y la prueba sigue hasta su fecha.

## 6. Documentación

- `docs/planes-de-suscripcion.md`: reemplazar la estructura de planes, precios, límites, fundador y afiliados por lo de este documento.
- `docs/plan-mvp.md`: agregar el cambio del dueño que vende en Libreta (punto 4.3).
- Claude Doc "Caja Simple: planes de suscripción": actualizarlo con estos precios.

## 7. Orden de implementación

1. **Dueño que vende en Libreta** (4.3), con sus tests.
2. **Migración:** `Pro` en el enum, `plan_usd`, límite de empleados, `Sucursales` fuera de la venta, `founder_discount = 0.30`, bonos de afiliados por plan.
3. **`plans.ts`**, etiquetas y tests de paridad con la base.
4. **Pantallas:** `/planes`, landing, Plan, invitar empleados, afiliados.
5. **Documentación y novedades**, versión 1.0.0.
6. Aplicar la migración en producción **antes** del deploy de Vercel, revisar `/planes` y hacer un cobro de prueba de cada plan.
7. Con NIT: `tax_rate = 0.05` (o 0.075).

## 8. Checklist antes de pasar a `main`

- [ ] `pnpm test`, `astro check` y `pnpm build` en verde.
- [ ] `planUsd` y `private.plan_usd` coinciden (test de paridad).
- [ ] En Libreta: el dueño vende y cierra el día; no puede invitar empleados y ve la tarjeta para mejorar.
- [ ] En Caja: el cuarto empleado se rechaza con un mensaje claro.
- [ ] Al bajar de plan no se borra nada y los empleados de más no pueden abrir turno.
- [ ] Un negocio que estaba en `Sucursales` aparece en Caja con sus sucursales como extras.
- [ ] El cobro de Caja con 2 sucursales extra da US$ 33 al mes.
- [ ] El precio fundador aplica 30 % el primer año.
- [ ] El bono del afiliado se crea en el segundo pago con el monto del plan.
- [ ] `/privacidad` y `/terminos` mencionan los planes y, si aplica, a Groq.

## 9. Números de referencia

Lo que queda por negocio al mes (sin impuesto, con Bs 11,78): Caja **Bs 177**, Caja Fuerte **~Bs 300** (descontando ~US$ 3,50 de IA), sucursal extra **Bs 106**.

Con una mezcla de 60 % Caja, 25 % Caja Fuerte y 15 % Caja con 3 locales (promedio ~Bs 240), y ~Bs 1.000 al mes de costos fijos:

| Meta mensual | Negocios pagando | Con 40 % por afiliados |
| ------------ | ---------------- | ---------------------- |
| Bs 5.000     | 25               | 28                     |
| Bs 8.000     | 38               | 43                     |
| Bs 12.000    | 54               | 62                     |

Para un afiliado: 10 negocios en Caja en un mes son **Bs 2.500** en bonos.

## 10. Qué validar en el piloto

- ¿Los negocios con empleados aceptan Caja a ~Bs 130 (fundador)? Meta: 3 de 5.
- ¿Cuántos empleados tiene un negocio típico? Confirma si el tope de 3 de Caja está bien.
- ¿Algún negocio del piloto pagaría Caja Fuerte? ¿Cuántas conversaciones de WhatsApp tiene al mes?
- ¿Los dueños que trabajan solos usan Libreta todos los días?

## 11. Preguntas abiertas

- ¿El tope de Caja es de 3 empleados **por negocio** o **por sucursal**? Este documento asume por negocio.
- ¿La puesta en marcha en Caja la cobra el afiliado o Caja Simple?
- ¿Qué pasa con los usuarios de Libreta que hoy tienen empleados de prueba? Propuesta: 30 días de aviso antes de aplicar el límite.
