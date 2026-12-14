# Cuentas abiertas por mesa y comandas a cocina

Especificación de procesos para que Caja Simple reemplace la pizarra de comandas en restaurantes.
Caso de origen: restaurante de pacú y pollo a la parrilla (Tarija), visitado el 12 de diciembre de 2026.
Rama base: `dev`. Los nombres de tablas y funciones son propuestas: ajustarlos a los nombres reales del código.

## 1. El problema

- Los meseros anotan el pedido en papel, lo llevan a cocina y la comanda termina **clavada en una pizarra de plastoformo**.
- Cuando el cliente paga, el cajero busca la comanda y la marca con un marcador.
- Los riesgos: comandas que se caen o se pierden, mesas confundidas, platos servidos y no cobrados, y el cajero buscando el papel mientras la gente espera.
- El dueño no sabe cuánto vendió cada mesero ni cuánto se anuló.

**Lo que hace la pizarra, y Caja Simple hoy no:** guardar los **pedidos abiertos**, que todavía no son ventas.

### 1.1 El restaurante piloto

| Dato | Valor |
|---|---|
| Mesas | ~10 |
| Meseros | 2 o 3 (toman pedidos en las mesas) |
| Cajero | 1 (solo él cobra) |
| Parrilla | 2 personas (pacú, pollo) |
| Cocina | 2 personas (papas, mote, acompañamientos) |
| Otros canales | Pedido en mostrador; reservas frecuentes |

## 2. Alcance

### 2.1 Entra en esta versión

- Mesas del local, configurables por el dueño.
- **Cuentas abiertas**: por mesa, por nombre (mostrador o para llevar) o por reserva.
- Cargar platos a una cuenta y **enviar la comanda** a las estaciones.
- **Estaciones** (Parrilla, Cocina, Bebidas…) con su propia pantalla, que muestra solo lo que le toca.
- Pedir la cuenta (precuenta), cobrar y que la cuenta se convierta en **venta del turno del cajero**.
- Anular platos o cuentas con motivo y permiso.
- Cambiar de mesa y juntar mesas.
- Reportes: ventas por mesero, anulaciones y tiempos de preparación.

### 2.2 Queda fuera (versiones siguientes)

- **Reservas** (candidatas al asistente de WhatsApp de Caja Fuerte).
- Dividir una cuenta entre varias personas, más allá de cobrar con varios medios de pago.
- Propinas.
- **Impresión térmica** de comandas. La primera versión usa pantallas: imprimir desde una app web en impresoras térmicas es frágil y conviene resolverlo aparte.
- Modificadores con precio (por ejemplo, "porción extra de yuca +Bs 5"). En esta versión solo hay **notas** de texto libre ("sin ensalada", "bien cocido").
- Funcionar sin conexión (ver riesgos, sección 10).

## 3. Conceptos

| Concepto | Qué es |
|---|---|
| **Mesa** | Lugar físico del local, con nombre o número ("Mesa 4", "Terraza 2"). Pertenece a una sucursal. |
| **Cuenta** | Lo que debe un grupo de clientes. Puede estar en una mesa, o sin mesa (mostrador, para llevar). Todavía **no es una venta**. |
| **Ítem** | Un plato o producto dentro de la cuenta, con cantidad, precio congelado y nota. |
| **Comanda** | Un envío de ítems a cocina. Una cuenta puede tener varias ("después pidieron 2 gaseosas más"). |
| **Estación** | Lugar donde se prepara: Parrilla, Cocina, Bebidas. Cada producto tiene una estación, o ninguna si no se prepara (por ejemplo, una gaseosa que sirve el mismo mesero). |
| **Pantalla de estación** | Un celular o tablet en la estación que muestra los ítems pendientes. No es un empleado. |

## 4. Roles y permisos

| Acción | Mesero | Cajero | Dueño | Pantalla de estación |
|---|---|---|---|---|
| Ver el mapa de mesas | Sí | Sí | Sí | No |
| Abrir cuenta, cargar platos, enviar comanda | Sí | Sí | Sí | No |
| Agregar notas | Sí | Sí | Sí | No |
| Quitar un ítem **no enviado** | Sí | Sí | Sí | No |
| Anular un ítem **ya enviado** | No (lo pide) | Sí, con motivo | Sí, con motivo | No |
| Anular una cuenta entera | No | Sí, con motivo | Sí, con motivo | No |
| Cambiar o juntar mesas | Sí | Sí | Sí | No |
| Pedir la cuenta (precuenta) | Sí | Sí | Sí | No |
| **Cobrar** | No | Sí | Configurable* | No |
| Marcar ítem "en preparación" / "listo" | No | No | Sí | Sí |
| Configurar mesas y estaciones | No | No | Sí | No |

\* Hoy el dueño no opera la caja (`owner_does_not_operate_cash`). Se mantiene la regla actual. Si el plan Libreta habilita que el dueño venda (punto 4.3 del documento de planes), aplica lo mismo aquí.

- El **mesero** es un empleado con un rol nuevo, `mesero`, que puede abrir turno de atención pero **no maneja dinero**.
- El **cajero** es el rol actual de quien abre turno de caja.
- Un mismo empleado puede tener ambos permisos (negocios chicos donde el mesero también cobra).

## 5. Estados

### 5.1 Cuenta

```
abierta ──► por_cobrar ──► cobrada
   │            │
   │            └──► abierta   (pidieron algo más después de la precuenta)
   └──────────────► anulada    (con motivo; solo cajero o dueño)
```

- **abierta**: se pueden cargar ítems y enviar comandas.
- **por_cobrar**: el cliente pidió la cuenta. Aparece destacada en la pantalla del cajero. Si se carga otro ítem, vuelve a `abierta`.
- **cobrada**: cerrada y convertida en venta. Ya no se modifica; las correcciones se hacen como hoy se corrigen las ventas.
- **anulada**: cerrada sin venta. Los ítems que ya se prepararon cuentan como **merma** en el reporte.

### 5.2 Ítem

```
borrador ──► enviado ──► en_preparacion ──► listo ──► entregado
   │            │              │              │
   └─ (se quita)└──────────────┴──────────────┴──► anulado (con motivo)
```

- **borrador**: cargado, pero todavía no se envió a cocina. Se puede quitar sin dejar rastro.
- Los ítems **sin estación** (gaseosa, agua) pasan directo de `borrador` a `entregado` al enviar.
- `en_preparacion` es opcional: la estación puede pasar de `enviado` a `listo` con un solo toque.

## 6. Procesos

### P1. Abrir una cuenta en una mesa

1. El mesero ve el **mapa de mesas**: libres, ocupadas y por cobrar, con el total de cada una.
2. Toca una mesa libre → se abre una cuenta nueva con esa mesa, el mesero como responsable y la hora.
3. Opcional: número de personas.

**Reglas**
- Una mesa tiene como máximo **una cuenta abierta** a la vez (salvo que se junten mesas, P9).
- Si dos meseros tocan la misma mesa libre al mismo tiempo, gana el primero; el segundo ve la cuenta que ya existe (control en la base con un índice único parcial).

### P2. Cargar el pedido y enviar la comanda

1. En la cuenta, el mesero busca productos (por categoría o buscador) y los agrega con cantidad y nota.
2. Los ítems quedan en **borrador** y se ven en la cuenta.
3. Toca **Enviar a cocina** → se crea una **comanda** con todos los ítems en borrador.
4. Cada ítem aparece en la pantalla de **su estación**: el pacú y el pollo en Parrilla, las papas y el mote en Cocina.

**Reglas**
- El precio del ítem se **congela** al agregarlo. Si el dueño cambia el precio después, la cuenta no cambia.
- Si el mesero sale de la cuenta con ítems en borrador, la app le avisa: "Tienes 3 platos sin enviar a cocina".
- Un plato que va con acompañamiento de otra estación (pacú con papas y mote) se maneja con **productos separados** o con una **nota** en esta versión. Ver pregunta abierta 12.4.

### P3. La estación prepara

1. La pantalla de Parrilla muestra los ítems pendientes **agrupados por comanda**, del más antiguo al más nuevo, con mesa, mesero, hora, cantidad y nota.
2. El parrillero toca el ítem → `en_preparacion` (opcional).
3. Cuando está listo, toca **Listo**.
4. Al mesero responsable le llega un aviso en la app: "Mesa 4: 2 pacú listos".

**Reglas**
- Una comanda con más de N minutos sin estar lista se marca en color (N configurable; por defecto 15 minutos).
- La pantalla se actualiza sola (Supabase Realtime). Si se pierde la conexión, muestra un aviso visible.
- Un ítem anulado que ya estaba en la pantalla se muestra **tachado** unos segundos y luego desaparece, para que la estación sepa que no lo prepare.

### P4. El mesero entrega

1. El mesero ve en la cuenta qué ítems están listos.
2. Al llevarlos, los marca **entregados** (uno por uno o "entregar todo lo listo").

En el piloto se puede medir si este paso aporta o molesta. Si molesta, `listo` se toma como `entregado`.

### P5. Agregar más a una cuenta abierta

Igual que P2. Cada envío crea una **comanda nueva**, para que la estación vea solo lo nuevo.

### P6. Pedir la cuenta

1. El mesero toca **Pedir la cuenta** → la cuenta pasa a `por_cobrar`.
2. Se muestra la **precuenta**: ítems, cantidades, precios y total. Se puede mostrar en el celular al cliente, o el cliente va a la caja.
3. En la pantalla del cajero, la cuenta aparece arriba y destacada.

**Reglas**
- Una cuenta con ítems que aún no se entregaron muestra un aviso al pedir la cuenta: "Hay 1 plato sin entregar". No lo bloquea.

### P7. Cobrar

1. El cajero abre la cuenta desde **Cuentas por cobrar** o desde el mapa de mesas.
2. Revisa el total y elige el medio de pago: efectivo, QR u otros que ya existan en la app. Puede combinar medios.
3. Si es efectivo, ingresa el monto recibido y ve el cambio.
4. Confirma → la cuenta pasa a `cobrada`, la mesa queda **libre** y se crea una **venta** en el turno del cajero con todos los ítems no anulados.

**Reglas**
- La venta se registra **al cobrar**, no al abrir la cuenta. Así el cierre del día y el cuadre siguen funcionando igual que hoy.
- La venta guarda una referencia a la cuenta (`order_id`) y al mesero, para los reportes.
- El stock se descuenta **al cobrar**, igual que una venta normal. Los ítems anulados después de prepararse se reportan como merma, pero no descuentan stock en esta versión.
- Solo se puede cobrar con un **turno de caja abierto**.
- Si se necesita factura, se usan los mismos datos para facturar que en las ventas normales.

### P8. Anular

**Ítem no enviado:** el mesero lo quita sin más.

**Ítem enviado:**
1. El mesero toca **Pedir anulación** y elige un motivo: "El cliente cambió de idea", "Error del mesero", "Se demoró mucho", "Otro (texto)".
2. El cajero o el dueño lo aprueba desde su pantalla. En un negocio sin cajero conectado, el dueño lo aprueba desde su celular.
3. El ítem pasa a `anulado`. Si la estación ya lo había marcado listo, cuenta como merma.

**Cuenta entera:** solo el cajero o el dueño, con motivo. Ejemplo: "El cliente se fue sin consumir".

Todo queda en la **bitácora de la cuenta**: quién, cuándo y por qué.

### P9. Cambiar o juntar mesas

- **Cambiar:** "Mesa 4 → Mesa 7". La cuenta se mueve completa; la mesa 4 queda libre. Solo si la mesa de destino está libre.
- **Juntar:** dos mesas con cuentas abiertas se unen en una cuenta. Los ítems de la segunda pasan a la primera, y la segunda se cierra como `anulada` con motivo "Unida a la cuenta X" (sin merma).
- **Una cuenta en varias mesas** (grupo grande que junta mesas físicas): la cuenta tiene una mesa principal y mesas adicionales, que se ven ocupadas en el mapa.

### P10. Mostrador y para llevar

1. El cajero o el mesero toca **Nueva cuenta sin mesa** y escribe un nombre ("Don Carlos", "Para llevar 3").
2. El resto es igual: cargar, enviar a cocina, cobrar.
3. Si el cliente paga antes de recibir el pedido (común en mostrador), se puede **cobrar con ítems pendientes**: la cuenta pasa a `cobrada` y los ítems siguen visibles en las estaciones hasta estar listos.

### P11. Turnos, cambio de mesero y cierre del día

- Las cuentas son **del negocio, no del mesero**. Si un mesero termina su turno con cuentas abiertas, se **reasignan** a otro mesero (él mismo elige a quién, o el cajero o el dueño).
- Si el cajero cierra su turno con cuentas abiertas, las cuentas siguen abiertas y las cobra el siguiente turno de caja. El cierre de turno muestra un aviso: "Quedan 2 cuentas abiertas por Bs 340".
- **Cierre del día:** no se puede cerrar el día con cuentas abiertas. La app ofrece cobrarlas o anularlas con motivo.

### P12. Configuración inicial (puesta en marcha)

1. El dueño crea las **estaciones**: Parrilla, Cocina, Bebidas.
2. Asigna una estación a cada producto (o "sin estación").
3. Crea las **mesas** (número y nombre opcional; orden de presentación).
4. Invita a los meseros con el rol `mesero`.
5. En cada estación, abre la **pantalla de estación** en un celular o tablet con un código o QR que genera el dueño. El dispositivo queda vinculado a esa estación sin que nadie inicie sesión.

Este proceso es buen candidato para la **puesta en marcha asistida** del plan Caja (con costo) o de Caja Fuerte (incluida).

## 7. Cambios en la base de datos

Una migración nueva, por ejemplo `supabase/migrations/2026121XXXXXXX_cuentas_abiertas.sql`.

### 7.1 Tablas nuevas

| Tabla | Columnas principales |
|---|---|
| `dining_tables` | `id`, `business_id`, `branch_id`, `name`, `sort`, `active` |
| `stations` | `id`, `business_id`, `branch_id`, `name`, `sort`, `active` |
| `station_devices` | `id`, `station_id`, `token_hash`, `created_by`, `last_seen_at`, `revoked_at` |
| `orders` (cuentas) | `id`, `business_id`, `branch_id`, `table_id` (nullable), `label` (para cuentas sin mesa), `guests`, `status` (`abierta` / `por_cobrar` / `cobrada` / `anulada`), `waiter_id`, `opened_at`, `closed_at`, `sale_id` (nullable), `void_reason` |
| `order_tables` | `order_id`, `table_id` (mesas adicionales de una cuenta) |
| `order_tickets` (comandas) | `id`, `order_id`, `sent_by`, `sent_at` |
| `order_items` | `id`, `order_id`, `ticket_id` (nullable mientras es borrador), `product_id`, `name_snapshot`, `unit_price`, `qty`, `note`, `station_id` (copiado del producto al enviar), `status`, `ready_at`, `delivered_at`, `void_reason`, `voided_by` |
| `order_events` | `id`, `order_id`, `item_id` (nullable), `type`, `actor_id`, `payload jsonb`, `created_at` (bitácora) |

### 7.2 Cambios en tablas existentes

- `products`: columna `station_id` (nullable).
- `sales` (o como se llame la tabla de ventas): columnas `order_id` y `waiter_id` (nullable).
- `employees`: el rol `mesero` (en el enum o en la columna de permisos que ya exista).

### 7.3 Reglas en la base

- Índice único parcial: **una cuenta abierta por mesa**, `unique (table_id) where status in ('abierta','por_cobrar')`.
- Las funciones que cambian estado (`send_ticket`, `request_bill`, `charge_order`, `void_item`, `void_order`, `move_order`, `merge_orders`) son **funciones RPC** con `security definer` y validan rol y estado. La app no actualiza `status` directamente.
- `charge_order` crea la venta y cierra la cuenta **en una sola transacción**, con el mismo cálculo de totales y stock que una venta normal (reutilizar la función de ventas existente, no duplicarla).
- RLS: cada rol ve solo las cuentas de su negocio y sucursal. La pantalla de estación solo lee los `order_items` de su estación con `status` en `enviado`, `en_preparacion` o `listo`, y solo puede cambiar ese `status`.
- Realtime habilitado en `orders` y `order_items` para el mapa de mesas, la caja y las pantallas de estación.

## 8. Pantallas

| Pantalla | Quién | Qué muestra |
|---|---|---|
| **Mapa de mesas** | Mesero, cajero, dueño | Cuadrícula de mesas: libre (gris), ocupada (con total y minutos), por cobrar (destacada). Botón "Cuenta sin mesa". |
| **Cuenta** | Mesero, cajero, dueño | Ítems por estado, total, notas, botones Enviar a cocina, Pedir la cuenta, Cambiar mesa, Pedir anulación. |
| **Pantalla de estación** | Dispositivo de estación | Tarjetas por comanda (mesa, mesero, hora, ítems, notas), en letra grande. Tocar = listo. Contador de pendientes. |
| **Caja: cuentas por cobrar** | Cajero | Lista con las cuentas `por_cobrar` primero, luego las abiertas. Cobro con cambio. Anulaciones pendientes de aprobar. |
| **Configuración: mesas y estaciones** | Dueño | Alta, orden y desactivación. Asignar estación a productos (en lote). Generar código de pantalla de estación. |
| **Reportes** | Dueño | Ventas por mesero, ticket promedio por mesa, anulaciones (por motivo y por persona), merma, tiempo promedio de preparación por estación y hora. |

**Modo en vivo** (ya existe en Caja): agregar las mesas ocupadas y el total en cuentas abiertas.

Diseño: la pantalla de mesero se usa **de pie y con una mano**. Botones grandes, pocos toques para cargar los platos más vendidos (fila de "favoritos" arriba).

## 9. Planes

| | Libreta | Caja | Caja Fuerte |
|---|---|---|---|
| Cuentas abiertas (sin mesas ni estaciones) | Sí | Sí | Sí |
| Mesas | No | Sí | Sí |
| Estaciones y pantallas de estación | No | Sí | Sí |
| Meseros | No (no hay empleados) | Cuentan dentro del límite de empleados | Ilimitados |
| Reportes por mesero y anulaciones | No | Sí | Sí |

- Las **pantallas de estación no cuentan como empleados**.
- **Problema con el límite de Caja:** el restaurante piloto tiene 2 o 3 meseros y 1 cajero, o sea **3 o 4 empleados**, y Caja permite 3. Opciones en la pregunta abierta 12.1.

## 10. Riesgos

- **Conexión:** si el wifi o los datos fallan, los meseros no pueden enviar comandas. En esta versión la app **avisa con claridad** y no pierde lo cargado (los ítems en borrador se guardan en el dispositivo hasta que vuelva la conexión). El modo sin conexión completo queda para después. En el piloto, confirmar la calidad de la conexión del local.
- **Adopción en hora pico:** si cargar un pedido es más lento que escribirlo en papel, los meseros vuelven al papel. La meta es **cargar un pedido típico en menos de 20 segundos**.
- **Pantallas en cocina:** calor, grasa y manos ocupadas. Un celular viejo en un soporte, con letra grande y un solo toque por ítem. Evaluar si prefieren papel impreso (sección 2.2).
- **Celulares de los meseros:** confirmar que cada mesero tiene un celular con datos o wifi. Si no, una tablet compartida.

## 11. Orden de implementación

1. **Migración:** tablas, índice único de mesa, rol `mesero`, `station_id` en productos, funciones RPC, RLS y Realtime.
2. **Configuración:** mesas, estaciones, productos con estación y código de pantalla de estación.
3. **Cuenta y mapa de mesas** (P1, P2, P5, P9, P10), con tests de las RPC.
4. **Pantalla de estación** (P3) con Realtime.
5. **Caja: cobro de cuentas** (P6, P7), reutilizando la creación de ventas, y **anulaciones** (P8).
6. **Turnos y cierre del día** con cuentas abiertas (P11).
7. **Reportes** por mesero, anulaciones y tiempos.
8. Versión: es una función nueva, así que según `AGENTS.md` correspondería un cambio **menor** (revisar si se lanza junto con la 1.0.0 de los planes nuevos). Nota en `src/content/novedades/`.

## 12. Preguntas abiertas

1. **Límite de empleados de Caja con meseros.** Opciones:
   - a) Subir el tope de Caja a 5 personas. Los restaurantes casi siempre van a tener más de 3, y el costo para Caja Simple no cambia.
   - b) Que los meseros cuenten aparte con un tope propio (por ejemplo, 3 empleados de caja + 5 meseros). Más justo, pero complica explicar el plan.
   - c) Mantener 3 y que el restaurante pase a Caja Fuerte. Riesgo: Bs 360 al mes puede espantar al primer restaurante.
2. ¿El dueño puede cobrar en este negocio, o se mantiene `owner_does_not_operate_cash`?
3. ¿El cliente paga en la mesa (el mesero lleva el QR o el cambio) o va a la caja? Si paga en la mesa, el mesero estaría manejando dinero y cambia el modelo de roles.
4. **Platos con acompañamiento de otra estación** (pacú con papas y mote): ¿productos separados, nota, o "combos" que se dividen solos entre Parrilla y Cocina? Los combos son lo correcto a mediano plazo, pero se puede empezar con productos separados.
5. ¿Las bebidas las sirve el mesero o hay una estación de bebidas?
6. ¿Prefieren pantallas o papel impreso en cocina?
7. ¿Hay medio plato, porción o precios por tamaño (pacú chico / grande)? Si sí, ¿son productos distintos?

## 13. Qué observar en la visita de hora pico

- Cuánto tarda hoy un mesero en tomar un pedido y llevarlo a cocina.
- Cómo se reparte la comanda entre parrilla y cocina (¿una sola hoja?, ¿la cantan en voz alta?).
- Cuándo y cómo llega la comanda a la pizarra, y cómo la encuentra el cajero.
- Si hay errores: comandas perdidas, mesas confundidas, platos no cobrados, clientes esperando para pagar.
- Cuántos pedidos son de mostrador o para llevar, y cómo se cobran.
- Conexión a internet del local y qué celulares usan los meseros.
- Cómo toman y anotan las reservas (para la versión siguiente).

## 14. Qué validar en el piloto

- Los meseros usan la app en hora pico **sin volver al papel**, al menos la segunda semana.
- La pizarra desaparece.
- Cero cuentas abiertas al cierre del día sin explicación.
- El dueño mira el reporte por mesero o de anulaciones al menos una vez por semana.
- Cuánto pagarían: ¿Caja a precio fundador (~Bs 130) les parece razonable?