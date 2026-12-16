# Diseño de Caja Simple

Tono cálido y cercano, con modo claro y oscuro. Los valores base viven en `src/styles/tokens.css`; `/app/*` y `/auth/*` los redefinen en su propia hoja (`app-surface.css`, `auth.css`). Los componentes usan solo `var(--…)`, nunca colores hex sueltos.

## Reglas

- **El acento es escaso.** `--color-primary` (índigo, el color de Caja Simple) se reserva para la acción principal, el ítem activo, la señal «En curso» y el logo.
- **Color del negocio:** dentro de un negocio manda su color, uno de los 10 de `src/data/brand.ts` (ámbar por defecto; rojo, fucsia, violeta, azul, celeste, turquesa, verde, lima y grafito, el neutro), con los tonos repartidos por la rueda (OKLCH, cada ~35°). Cada uno tiene dos papeles: **relleno** (`--color-brand`, con `--color-on-brand` encima y `-hover`): botones primarios, `.play-btn`, píldoras elegidas, degradado de encabezados y el sello o la inicial del negocio; y **tono legible** (`--color-primary`, `--color-focus`): texto, íconos activos, bordes, anillos, casillas y conmutadores. Ámbar, celeste, turquesa y lima se rellenan brillantes con texto oscuro (oscurecidos para aguantar blanco se ven café o apagados); el resto, con su tono y texto blanco; en oscuro, todos con texto oscuro. Nunca texto sobre el panel en `--color-brand`. Fuera de `/app` `--color-brand` no existe: se escribe `var(--color-brand, var(--color-primary))`. `brandStyle()` (en el `<body>`, `Layout.astro`) suma el fondo suave (`--color-primary-soft`) y los **neutros con el tono del color** (suelo, panel, superficies, bordes y barra de desplazamiento), generados en OKLCH con la misma claridad para todos, así el contraste no cambia. En el menú, el selector de negocio lleva su logo (o inicial), fondo suave y franja del relleno. No toman el color los significados (ingresos, gastos, avisos, turnos, categorías) ni las miniaturas de sucursal. No hay selector libre: cada color cumple AA en los dos temas (lo prueba `brand.test.ts`). El logo de Caja Simple usa `--color-logo` y siempre es índigo; fuera de un negocio (landing, acceso, «Tus negocios», «Tu cuenta») el acento es el índigo. Violeta va a ~322° para no confundirse con el índigo (~277°) ni con el turno noche (~297°). Se elige con `BrandColorField.astro` al crear el negocio y en Configuración: muestras con el nombre escrito, vista previa en vivo (en Configuración, en toda la página; al crear el negocio, solo en las vistas previas: la página sigue en índigo) y en una miniatura con conmutador claro/oscuro (`BrandPreview.astro`), «Volver al color guardado» y, con un logo recién elegido, la sugerencia «De tu logo: azul. Usar este color» (`src/lib/logo-color.ts`), sin cambiarlo solo. Lo que guía la vista son los colores con significado.
- **Nada se comunica solo con color.** Los montos llevan signo (`+` / `−`), las alertas llevan ícono y los turnos su nombre escrito.
- **Montos:** ingreso → `--color-income` con `+`; gasto → `--color-expense` con `−`; saldo → `--color-text`, y en `--color-expense` solo si es negativo. Siempre con la clase `.num` (cifras tabulares). La diferencia de un cierre se escribe «Sobran Bs 5,00» o «Faltan Bs 5,00» (`differenceLabel()` en `format.ts`), nunca con signo.
- **Advertencias** (stock bajo, caja descuadrada) → `--color-warning` sobre `--color-warning-soft` y con ícono, para no confundirlas con el ámbar de los negocios.
- **Chips** (turnos, estados): texto con el color fuerte sobre el `-soft` correspondiente, en `--text-xs` + `--font-semibold`.
- **Contraste:** todo el texto cumple WCAG AA en los dos temas. `--color-text-subtle` solo se usa en placeholders y datos poco importantes.
- **Tema:** sigue `prefers-color-scheme`. `data-theme="light" | "dark"` en `<html>` lo fuerza. El botón es `src/components/ThemeToggle.astro` (luna/sol, `aria-pressed`, guarda la elección); va en el Sidebar de la app, primero en la barra de la landing y, en el acceso, fijo arriba a la derecha (en móvil, junto al título bajo la franja de la pizarra).

## Colores

### Neutros (base)

Neutros fríos (gris con un toque azul), para que el índigo y los colores con significado resalten.

| Token | Claro | Oscuro | Uso |
|---|---|---|---|
| `--color-bg` | `#F8F9FB` | `#0E1014` | Fondo de la página |
| `--color-surface` | `#FFFFFF` | `#16191E` | Tarjetas, sidebar, modales |
| `--color-surface-muted` | `#F1F3F6` | `#1F2329` | Hover, superficies secundarias |
| `--color-border` | `#E3E6EB` | `#2B3038` | Bordes y divisores |
| `--color-border-strong` | `#CBD0D8` | `#3D434D` | Bordes de controles decorativos |
| `--color-input-border` | `#858C97` | `#717883` | Bordes de inputs (≥3:1) |
| `--color-text` | `#14161A` | `#EEF0F3` | Texto principal |
| `--color-text-muted` | `#5A616C` | `#A3AAB5` | Texto secundario, etiquetas |
| `--color-text-subtle` | `#6B727D` | `#8F96A1` | Placeholders |

### Marca

**Logo:** una caja abierta y un check que entra en ella, por «la caja cuadra». Va en trazo redondeado de 3/32 sobre un cuadrado índigo de radio 8/32, y se lee desde 16 px. En la página es `Logo.astro`: el cuadrado es `currentColor` (`--color-logo`, el índigo de cada tema) y el trazo es `--color-surface`. Los archivos están en `public/brand/`: `logo.svg`, `logo-512.png`, `logo-wordmark.svg` y `.png` (con «Caja Simple» en Plus Jakarta Sans 800 a trazos). Además están `public/favicon.svg` (con el índigo claro en tema oscuro), `favicon.ico`, `public/icons/` (PWA, con el maskable en la zona segura) y `public/og.png`, la vista previa al compartir de 1200×630. Todos salen de `scripts/brand/generate.mjs` (`CHROME_PATH=<Edge o Chrome> node scripts/brand/generate.mjs`; sin `CHROME_PATH` no rehace `og.png`).

| Token | Claro | Oscuro | Uso |
|---|---|---|---|
| `--color-primary` | `#4338CA` | `#A5B4FC` | Botón principal, ítem activo |
| `--color-primary-hover` | `#3730A3` | `#C7D2FE` | Hover del botón principal |
| `--color-primary-soft` | `#EEF0FF` | `#1E2140` | Fondo del ítem activo |
| `--color-on-primary` | `#FFFFFF` | `#14161A` | Texto sobre primario |
| `--color-focus` | `#4338CA` | `#A5B4FC` | Anillo de foco (2px) |
| `--color-logo` | `#4338CA` | `#A5B4FC` | El logo, también dentro de un negocio |

### Con significado (texto / fondo `-soft`)

| Token | Claro | Oscuro | Uso |
|---|---|---|---|
| `--color-income` | `#2A7548` / `#E8F5EC` | `#5CC88A` / `#1A2E22` | Ingresos, ventas, éxito |
| `--color-expense` | `#B4233C` / `#FCEBEE` | `#F27A8C` / `#3A1C22` | Gastos, negativos, errores |
| `--color-warning` | `#8A6100` / `#FEF6D8` | `#E8C35A` / `#33290F` | Stock bajo, descuadres |
| `--color-info` | `#2B6CB0` / `#E8F1FB` | `#7AB3F0` / `#16263A` | Avisos neutrales |

### Turnos (texto / fondo `-soft`)

| Turno | Token | Claro | Oscuro |
|---|---|---|---|
| Mañana | `--color-shift-morning` | `#1F6F99` / `#E4F2FA` | `#7CC4EA` / `#152A36` |
| Tarde | `--color-shift-afternoon` | `#C2410C` / `#FFEDE3` | `#FB9A6A` / `#3A2216` |
| Noche | `--color-shift-night` | `#6A36B5` / `#F0EBFE` | `#C3AAFE` / `#221A32` |

### Sucursales

`--color-branch-1` … `--color-branch-6`, asignados en orden, para gráficos, leyendas y avatares: índigo, ámbar, verde, violeta, turquesa, naranja (más claros en modo oscuro). A partir de la séptima sucursal se repite la paleta y se agrega una etiqueta o un patrón.

### Planes

Cada plan tiene su color en `PlanCard` (franja, ícono, nombre y checks), con su `-soft` y `--color-on-plan` encima: **Libreta** azul (`--color-plan-libreta` `#1D5F8F` / `#86BDE8`), **Caja** el índigo de la marca (`--color-plan-caja` `#4338CA` / `#A5B4FC`) y **Caja Fuerte** grafito, la bóveda (`--color-plan-fuerte` `#3F4752` / `#B4BCC7`). Caja lleva «Más elegido» escrito: el color solo refuerza.

### Mundo de `/app/*`

`src/styles/app-surface.css` redefine los tokens solo bajo `:root:has(> body.app-surface)` (la clase la pone `Layout.astro`), así `.btn`, `.input`, `.card`, `.table` y `.modal` de `global.css` toman el mundo de la app sin tocar la landing ni el acceso. La jerarquía sale del tono de la superficie, no de bordes ni sombras.

| Token | Claro | Oscuro | Uso |
|---|---|---|---|
| `--color-bg` | `#E4E7EB` | `#08090B` | Suelo detrás de los paneles y de la barra del turno |
| `--color-surface` | `#FFFFFF` | `#131519` | Paneles (navegación y contenido), popovers |
| `--color-surface-muted` | `#F1F3F5` | `#1D2025` | Superficie elevada: tarjetas, inputs, ítem activo |
| `--color-surface-hover` | `#E7EAEE` | `#272B31` | Hover de filas y tarjetas, sucursal actual, arte sin tono |
| `--color-border` | `#E1E4E9` | `#262A30` | Línea bajo el encabezado de tabla, divisores de cifras |
| `--color-border-strong` | `#7D848F` | `#737A85` | Bordes de inputs y botón secundario (≥3:1 sobre panel y elevada) |
| `--color-text` / `-muted` / `-subtle` | `#14161A` / `#545B66` / `#5F6670` | `#F1F3F5` / `#A9B0BA` / `#8F96A1` | Texto (≥4.5:1 sobre panel y elevada) |

Marca, significado, turnos y sucursales no cambian. Fuera de un negocio el acento es el índigo; dentro, el color del negocio (`brandStyle()`, ámbar por defecto), que va en el botón redondo de acción (`.play-btn`), el ícono del ítem activo, el nombre de la sucursal actual, el punto de «En curso» y el anillo del turno abierto.

## Tipografía

**Plus Jakarta Sans Variable**, instalada localmente con `@fontsource-variable/plus-jakarta-sans` → `--font-sans`.

**Escala de `/app/*`:** en escritorio (≥769px) la raíz baja a 15px (`Layout.astro`), así todo lo que está en `rem` queda un poco más compacto; los controles miden 2.5rem con mouse y 2.75rem con pantalla táctil. Lo que se escribe en un campo nunca baja de 16px.

| Peso | Token | Uso |
|---|---|---|
| 400 | `--font-regular` | Texto general |
| 500 | `--font-medium` | Etiquetas, descripción del encabezado |
| 600 | `--font-semibold` | Navegación, etiquetas de campo, encabezados de tabla |
| 700 | `--font-bold` | Botones, ítem activo, títulos de tarjeta, cifras |
| 800 | `--font-extrabold` | En `/app` y la landing: títulos de página y de sección, marca, cifras KPI, monogramas |

Los tamaños son **fluidos**: cada uno es un `clamp()` que crece de forma lineal entre un viewport de 360px y uno de 1280px. Los interlineados (`--text-*-lh`) no tienen unidad.

| Token | 360px → 1280px | Interlineado | Uso |
|---|---|---|---|
| `--text-xs` | 12 → 13px | 1.33 | Badges, chips de turno, notas |
| `--text-sm` | 14 → 15px | 1.43 | Tablas, navegación, texto secundario, ayudas |
| `--text-base` | 16 → 17px | 1.5 | Texto general, inputs (nunca menos de 16px), título de `MediaCard` |
| `--text-lg` | 17 → 18px | 1.55 | `.card-title` |
| `--text-xl` | 18 → 20px | 1.4 | Título de modal |
| `--text-2xl` | 20 → 24px | 1.33 | h2 en `/app` (800) |
| `--text-3xl` | 24 → 30px | 1.2 | Títulos grandes fuera de la app |
| `--text-4xl` | 28 → 36px | 1.1 | Cifras KPI, total en «Registrar venta» |
| `--text-display` | 32 → 56px | 1.05 | Solo en `/app`: h1 del encabezado de página |

- En `/app`, h1 y h2 llevan `letter-spacing: -0.02em`; el h1 del encabezado, `-0.035em`, y las cifras KPI, `-0.03em`. Fuera de la app, a partir de `--text-xl`, `-0.01em`.
- Para nuevos tamaños, mantener la misma interpolación: `clamp(min, a + b·vw, max)` con `b = (max − min) / 920px × 100` y `a = min − b × 3.6px`.
- Los números (montos, cantidades, horas) llevan la clase `.num` (`tabular-nums`).

## Íconos

Se usan los componentes de [Lucide](https://lucide.dev/icons) vía `@lucide/astro`: `import { Wallet } from "@lucide/astro"` → `<Wallet size={20} stroke-width={1.75} />`. Lucide agrega `aria-hidden` y heredan el color con `currentColor`. No se escriben SVG a mano, salvo marcas: el logo (`Logo.astro`) y la «G» de Google (`public/google.svg`).

## Estructura de `/app/*`

El mundo de la app es el de un reproductor de música con la marca de Caja Simple: suelo oscuro, paneles redondeados, píldoras, botones redondos y arte cuadrado para cosas (círculo para personas). Nada de la marca de Spotify: ni su verde, ni su logo, ni su tipografía.

- **Del reproductor se toma la forma, nunca sus metáforas de audio.** Paneles, barra fija abajo, arte cuadrado y píldoras sí; tiempos de canción, ecualizadores, reproducir/pausar o listas con duración, no. Cada pieza muestra datos de la caja: montos, turnos, stock.

- **Shell** (`Layout.astro`): `<body>` es una grilla de `18.5rem | 1fr` a toda la altura (`100dvh`) sobre `--color-bg`, con `0.5rem` de separación y de margen. A la izquierda la navegación; a la derecha `<main>`, un panel `--color-surface` con `--radius-panel` (8px) y su propio scroll. En una sucursal se suma abajo, a todo el ancho, la barra del turno.
- **Sin bordes ni sombras en los paneles:** se separan por el tono del suelo. Las sombras quedan para lo que flota: popovers, modales, la barra del turno en móvil y el arte de tarjetas y portadas.
- **Móvil (≤768px):** desaparece el suelo; todo queda sobre `--color-surface`, la navegación pasa a barra superior fija y la barra del turno a mini-reproductor fijo abajo.
- **Ancho de las páginas:** en pantallas grandes el contenido no se estira. Dentro de `<main>` va la columna `.page` (`data-page`), centrada y con un ancho máximo según la ruta: `pageWidth()` de `src/lib/page-width.ts` (la usan `Layout.astro` y el esqueleto de navegación; `Layout` acepta `width` para un caso especial).
  - `narrow` (68rem): formularios y listas cortas (Tu cuenta, Configuración, Ayuda, Novedades, Equipo, Hoy, Pedidos, Cobro, Mesas › Configurar).
  - `default` (84rem): resúmenes y datos (resúmenes, Ventas, Gastos, Reportes, Turnos, Por pagar, Equipo del negocio, Planes, el editor de producto, la cuenta de una mesa).
  - `wide` (104rem): galerías de tarjetas (Tus negocios, Buscar, Catálogo, Inventario, Sucursales, Promociones).
  - `full` (sin tope): superficies de trabajo que ganan con el ancho (Vender y el salón de Mesas); lo que adentro se estiraría va en columnas (`auto-fill`).
  - Lo que llega de borde a borde del panel (el degradado de `PageHeader`, el esqueleto, barras sticky) usa `var(--bleed)`, nunca `--main-pad`: es el margen de `main` más el aire a cada lado de la columna, y como padding alinea el texto con ella. En móvil vale lo mismo que `--main-pad`.
  - Una página nueva se agrega a `pageWidth()` (y a su test). Los párrafos de ayuda largos llevan `max-width: 65ch`.

## Navegación

- **Dos paneles apilados** (`Sidebar.astro`), los dos `--color-surface` con `--radius-panel`: arriba la marca (logo índigo, «Caja Simple» en 800 y el lema), la campana y el tema; abajo la biblioteca, que crece y hace scroll sola (la barra de scroll aparece al pasar el mouse) y termina en la tarjeta de usuario.
- **Biblioteca:** selector de negocio (`ContextSwitcher.astro`, son enlaces: muestra el rol en cada negocio con texto neutro, «Tu negocio» o «Trabajas aquí», y termina en «Tus negocios»), luego las secciones y al final «Sucursales». No hay selector de sucursal. En la sección de la sucursal, «Vender» va primero (lleva a «Registrar venta», que también está en la barra del turno), luego Resumen (solo dueño), Ventas, Gastos, Inventario y Turnos.
- **«Sucursales» una sola vez:** la sección del negocio no repite el enlace; el título de la biblioteca lleva a la derecha «Ver todas» (`.library-all`, solo para el dueño), que es el enlace a la página de sucursales y toma `aria-current` en ella.
- **Secciones:** el título es el nombre de la sucursal o del negocio, en `--text-sm`, 800 y `--color-text`, sin mayúsculas. Los enlaces (`--text-sm`, 600, `--color-text-muted`; `--color-text` al pasar) se definen en `src/data/navigation.ts`.
- **Según dónde estás:** en `/app`, «Cuenta» (Tus negocios, Tu cuenta); en las páginas del negocio, la sección del negocio; en una sucursal, la de la sucursal arriba y la del negocio debajo. La empleada nunca ve la sección del negocio ni el resumen de la sucursal.
- **Ítem activo:** `aria-current="page"`, fondo `--color-surface-muted`, texto `--color-text` en 700 y solo el ícono en ámbar (el ámbar sobre la superficie elevada clara no llega a AA como texto).
- **Sucursales como filas de biblioteca:** miniatura cuadrada de 2.75rem con la foto de la fachada (`branchImages()`: enlaces firmados del bucket `branch-images`, una sola petición por página); sin foto, el ícono `Store` en el color de la sucursal (`branchColor()`, el mismo orden que en «Sucursales») sobre ese color al 22%. Al lado, el nombre en 700 y, debajo, la dirección. La actual lleva `aria-current`, fondo `--color-surface-hover` y el nombre en ámbar. Al cambiar de sucursal se queda en la misma sección si el rol la puede ver.
- **Campana** (`NotificationBell.astro`): `.icon-btn` con el número de avisos sin leer, en texto y en el `aria-label` (el color solo refuerza). Abre un popover de 22rem (todo el ancho en móvil) con los avisos, «Marcar todo como leído» y, en una invitación pendiente, «Aceptar» y «Rechazar». Lo sin leer va en negrita, con fondo `--color-primary-soft` y un punto. Cada aviso lleva a lo que trata (`notificationHref()` en `src/data/routes.ts`): turnos y cierres a Turnos de su sucursal, stock bajo al Inventario, equipo a Empleados y el plan a Plan; todo el aviso es el enlace y el foco se dibuja en él. Si es de una sucursal, en lugar del ícono muestra su foto (2.75rem, radio 0.375rem) con el ícono del tipo en un círculo en la esquina, o sin foto el ícono sobre el color de la sucursal al 22 %.
- **Popovers:** Popover API nativa, `--color-surface`, `--shadow-md`, `border-radius: 0.75rem`.
- **Móvil:** la marca queda en una barra superior fija de 4rem (superficie al 92% con desenfoque) con el botón de menú; la biblioteca se abre a pantalla completa y el fondo queda `inert`.

## Encabezado de página

`PageHeader.astro` abre cada página de `/app` con el color de su entidad.

- **Degradado:** de arriba abajo, `--tint` al 40% → 14% (al 65%) → `--color-surface`, mezclado en `oklab`, de borde a borde del panel (anula el padding de `<main>` con `--main-pad`). `tint` es, por defecto, el relleno del color del negocio (`--color-brand`), también en las páginas de sucursal: el color de la sucursal queda para su miniatura y su arte. Con foto de fondo, encima va `--tint` al 35% arriba y la superficie con un 6% del tinte en el medio.
- **Fecha:** `eyebrow` (línea en `--text-sm` 600 sobre el h1) con `longDate()` de `src/lib/dates.ts`, «Martes 3 de noviembre», en toda página que muestra cifras de «hoy»: resúmenes, Vender, Ventas, Gastos y Turnos.
- **Título:** h1 en `--text-display`, 800, `-0.035em`, `text-wrap: balance`. Con `compact` (solo «Registrar venta») baja a `--text-3xl` y el degradado se acorta, para ver los productos en el primer pantallazo del celular.
- **Acción principal:** la del encabezado va en `.btn-primary` (Registrar gasto, Invitar empleado, Agregar sucursal…); el resto, en secundario.
- **Descripción:** `--text-sm`, 500, en `--color-text`: el `-muted` no llega a AA sobre el tinte.
- **Acciones:** van debajo del título, en una fila que se parte si no cabe.
- **Portada** (slot `cover`): cuadrada, de 6 a 12rem, radio 0.375rem y sombra; queda a la izquierda del título y baja encima a ≤480px. La usa el resumen de la sucursal, con el ícono `Store` sobre su color.

## Barra del turno

`src/components/app/ShiftBar.astro`, abajo en toda página de sucursal (`Layout` la muestra si recibe `context.shift`; los datos salen de `shiftBarData()` en `src/data/branch.ts`). Tiene la forma de la barra de un reproductor, pero lo que muestra siempre es la caja del turno abierto.

- **Escritorio:** sobre `--color-bg`, sin panel, en tres columnas.
  - **Izquierda:** el arte del turno (3.5rem, ícono sol, atardecer o luna sobre el `-soft` de su turno), «Turno mañana» y, debajo, la línea de estado: `.live-dot` + «En curso» en ámbar · horario («07:00–14:00», `(+1)` si termina al día siguiente) · sucursal. Pasada la hora de cierre, la línea cambia a «Pasó la hora de cierre (14:00)» en `--color-warning` con ícono. `shiftProgress()` (`src/lib/dates.ts`) lo decide en hora de Bolivia y se revisa cada minuto.
  - **Centro:** la cuenta del turno, como en el mostrador: Apertura · Ventas (`+`, `--color-income`) · Gastos (`−`, `--color-expense`) = Esperado en caja (800; en `--color-expense` si es negativo). Es un `<dl>`: los signos de los montos son la operación y el «=» va en CSS sin texto para lectores de pantalla.
  - **Derecha:** el `.play-btn` con `+` y «Registrar venta». A ≤1180px el texto del botón queda solo para lectores de pantalla y la cuenta pierde la apertura y el «=» (sin la apertura la suma no cierra); a ≤960px queda solo el esperado.
- **Sin turno abierto:** «Sin turno abierto» con un reloj y, a la derecha, `.btn-primary` «Abrir turno».
- **Nunca repite la página actual:** en «Registrar venta» no muestra ese botón y en «Turnos» no muestra «Abrir turno».
- **Móvil:** mini-reproductor fijo a 0.5rem de los bordes, `--color-surface-hover`, `--radius-panel` y `--shadow-md`. Quedan el arte, el turno con «En curso» (o «Pasó el cierre (14:00)»), el esperado y el botón (2.75rem). `<main>` reserva 6.5rem abajo.
- **El turno abierto en las páginas** (Turnos, resumen de la sucursal y del negocio, tarjeta de sucursal): la tarjeta lleva un anillo ámbar de 2px (`box-shadow: inset`) y «En curso» con `.live-dot` (`app-surface.css`), un punto de 0.5rem con un anillo que se expande y se apaga cada 2 s, como la luz de un equipo encendido. El texto siempre está: el punto solo acompaña y queda quieto con movimiento reducido.

## Botones, tarjetas y listas

- **Botones:** en `/app`, `.btn` es una píldora (`999px`) en 700; el primario crece a `scale(1.04)` al pasar el mouse y todos bajan a `0.98` al presionar. El secundario es transparente con borde `--color-border-strong` (`--color-text` al pasar). `.icon-btn` es redondo con hover `--color-surface-hover`. El `Button` de shadcn también es `rounded-full` y 700. Un botón nunca parte su texto (`.btn` lleva `white-space: nowrap`): si la etiqueta incluye un nombre, se deja corta («Entrar») con el nombre en `sr-only`, o se usa `.btn-label`, que lo corta con «…» y lleva el texto completo en `title`.
- **`.play-btn`:** el gesto de «reproducir». Círculo ámbar de 3rem con ícono `--color-on-primary` y sombra, para entrar o registrar. Siempre tiene nombre accesible (`aria-label`, `title` o el texto del enlace que lo contiene).
- **Cambios sin guardar:** un formulario de ajustes lleva `data-track-changes` (en `Modal`, `trackChanges`): «Guardar cambios» queda deshabilitado hasta que algo cambie de verdad (volver al valor original lo apaga otra vez), `[data-change-status]` dice «Sin cambios» o «Tienes cambios sin guardar» (con un punto ámbar que solo acompaña) y salir con cambios pide confirmación. Tras guardar, `data-success` muestra el toast («Cambios guardados.»). Si un cambio tiene consecuencias (el rubro), se explican en un `.notice` bajo el campo antes de guardar, y solo cuando de verdad cambia algo.
- **Campos:** `.input` con fondo `--color-surface-muted`, radio 0.375rem y borde `--color-border-strong`, que pasa a `--color-text-muted` al pasar el mouse.
- **Tarjetas:** `.card` y `Card` de shadcn (`--card` = `--color-surface-muted`) son superficies elevadas sin borde ni sombra, con `--radius-panel`.
- **Tarjeta tipo álbum** (`MediaCard.astro`, en «Tus negocios» dentro de `.media-grid`, columnas de mínimo 12.5rem): arte cuadrado con degradado del color de la entidad y monograma en 800 (o imagen; `round` para personas), título en 700 y subtítulo de hasta dos líneas. Toda la tarjeta es el enlace y el foco se dibuja en la tarjeta. Al pasar el mouse se aclara a `--color-surface-hover` y sube el `.play-btn`; en pantallas táctiles se ve siempre.
- **Vender** (`registrar-venta.astro`):
  - **Card de producto tipo álbum:** foto cuadrada (sin foto, `Package` sobre el color de su categoría al 22 %; el color es `colorAt()` por el orden de la categoría), nombre en 700 hasta dos líneas, precio en `--text-lg` 800 y stock («24 en stock», «⚠ Quedan 3» en `--color-warning`, «Sin stock», que baja en vivo con lo que va en la venta). Un botón invisible cubre toda la card y agrega uno; el foco se dibuja en la card.
  - **En la venta:** la card toma el anillo ámbar de 2px (como el turno abierto) y el `.play-btn` `+` se cambia por un stepper en píldora sobre el arte (`− 2 +`, `--color-surface` con `--shadow-md`). Las prendas con precio al vender no tienen stepper: cada toque es otra prenda y se cuentan con el chip «2 en la venta».
  - **Promoción de hoy:** junto al precio, el chip `.chip-income` con la promoción en texto («−20%», «3x2», «Bs 8,00»); en el carro, la línea suma «Nombre: −Bs X» en `--color-income` y el monto ya descontado.
  - **Agotado o sin turno:** el arte al 45 % y, si no queda stock, el chip «Sin stock» sobre la foto; el texto no se atenúa.
  - **Filtros:** píldoras por categoría (solo con 2 grupos o más), la activa invertida (`--color-text` sobre `--color-surface`), combinadas con la búsqueda. Atajos: `/` busca, Enter agrega el único resultado, Esc limpia.
  - **Carro:** cada línea con miniatura, nombre, «Bs 15,00 c/u» (o el campo de precio), stepper, total de la línea y «×» para quitarla. «Vaciar» va en el encabezado y pide confirmación con 2 líneas o más. Bajo el total, «Paga con (Bs)» calcula el cambio («Cambio: Bs 5,00» o «⚠ Faltan Bs 3,00» en `--color-expense`); no se guarda. El botón es «Cobrar Bs 45,00» («Cobrar» a ≤480px, con el total en `sr-only`).
- **Tarjeta de sucursal** (`BranchCard.astro`):
  - Arriba, la foto de la fachada en 16:9 con margen y radio 0.375rem. Sin foto, el degradado del color de la sucursal con el ícono `Store` y «Agregar foto». Las fotos están en el bucket privado `branch-images`.
  - Sobre la foto, el estado de la caja (chip con ícono), el lápiz para editar y el `.play-btn` «Entrar», que aparece al pasar el mouse (fijo en táctil).
  - Debajo, el nombre con su punto de color, la dirección y los empleados (con elipsis si no caben), los turnos como `ShiftChip` con horario y las cifras de hoy en tres columnas.
- **Primer negocio** (`FirstBusiness.astro`, en «Tus negocios» sin ninguno): h1 en `--text-display`, tres pasos numerados («Tu negocio», «Primera sucursal» y «Tu equipo», este con el chip «Opcional»; número en círculo `--color-text`) con el cuerpo en `--color-surface-muted` y los campos en `--color-surface`. El rubro va en tarjetas de radio con ícono (la elegida con borde de 2px `--color-text` e ícono ámbar). A la derecha, sticky sin scroll propio (en ventanas de menos de 640px de alto baja con la página), «Así se verá» (la misma `MediaCard` de «Tus negocios», sin enlace y a 13.5rem, con el nombre y el logo en vivo) y «Después de crearlo» (solo los títulos); a ≤960px queda una columna y la vista previa se oculta. El diálogo «Crear negocio» de quien ya tiene uno sigue corto (sin fotos ni turnos: usa los de siempre).
- **Tarjetas de turno y de invitación** (`ShiftsEditor.astro`, «Tu equipo»): borde fino, encabezado con «Turno N» / «Persona N» en 700 y, a la derecha, «Quitar» con `Trash` en `--color-expense` (fondo `--color-expense-soft` al pasar el mouse). Los turnos llevan a la izquierda el asa `GripVertical` para arrastrarlos (o moverlos con las flechas; un `aria-live` dice la posición nueva). `src/scripts/sortable.ts` hace que la tarjeta siga al puntero con `--shadow-md` y que las demás se deslicen a su lugar (FLIP, 220 ms; sin animar con movimiento reducido); lo mismo en las tarjetas de Turnos, con el asa junto al chip (solo la dueña, con dos turnos o más), una franja de 4px con el color de su momento del día y, junto al título, el chip con el momento escrito (`--color-shift-*` sobre su `-soft`), que sale de la hora de inicio.
- **Configuración del negocio** (`configuracion.astro`), índice lateral + secciones:
  - **Índice:** con el panel de 50rem o más, una columna de 13rem, sticky, con enlaces como los de la biblioteca: activo con `--color-surface-muted`, 700 e ícono ámbar; lo marca un `IntersectionObserver` con `aria-current`. Debajo, «Tu cuenta» como fila de persona. Más angosto, una fila de píldoras con scroll horizontal, la activa invertida, y «Tu cuenta» pasa a ser la primera fila del contenido.
  - **Secciones:** h2 en `--text-2xl` 800, descripción atenuada y el cuerpo en una superficie `--color-surface-muted` sin borde. «Negocio» pone el logo como portada (`PhotoField cover`) junto a los campos.
  - **Sucursales:** filas con arte cuadrado de 4.5rem (la foto de la fachada o `Store` sobre su color), chips de turnos y empleados, lápiz y «Entrar». La última fila, «Agregar sucursal», lleva el arte con borde punteado.
  - **Plan:** «Plan X» en `--text-4xl` 800, chip «Pagado hasta…» y el uso en cajas con ícono y texto. La barra se pone en `--color-warning` al tope.
  - **Eliminar:** título en `--color-expense` y la superficie mezclada con `--color-expense-soft`.
- **Página de producto** (`catalogo/[producto].astro` + `ProductEditor.tsx`): editor a la izquierda y, a ≥1024px, «Así se ve en el catálogo» a la derecha (sticky: la misma `ProductCard`, inerte, con lo que va escrito, y debajo cómo se vende y dónde en texto); en el celular, la vista previa pasa a una fila compacta arriba. Las secciones son h2 en `--text-xl` 800 con ayuda atenuada y el cuerpo en `.card`. «¿Cómo se vende?» es un control segmentado (riel `--color-surface-muted`; el elegido sube a `--color-surface` con sombra pequeña, anillo `--color-border-strong`, negrita e ícono en el acento; 2×2 en el celular) y debajo la explicación del elegido. Los precios usan `MoneyInput` (`form.tsx`): «Bs» fijo dentro del campo. Las acciones van en una barra de borde a borde del panel, sin tarjeta ni sombra: `--color-surface` con borde arriba, sticky abajo mientras se baja (con el margen de la barra del iPhone) y al ras del borde al final. «Borrar producto» en fantasma rojo a la izquierda (solo el ícono en el celular); a la derecha «Cancelar» en secundario y «Guardar cambios» en primario. «Personalizar» abre un diálogo con interruptores por sección y la lista de campos propios (subir, bajar y quitar con `.icon-btn`).
- **Planes** (`[negocio]/plan.astro`):
  - **Tarjetas:** arte cuadrado de 3rem por plan, con más color cuanto más abarca (Gratis neutro, Negocio `--color-primary-soft`, Sucursales `--color-primary`). El precio va en Bs como cifra KPI (`PlanPrice lead="bs"`, US$ de nota). Se ven 4 viñetas y el resto en «Ver N más». La tarjeta que corresponde a los locales de la calculadora lleva el anillo ámbar de 2px y el chip «Lo que pagas»; «Elegir» pone sus locales en el stepper. El plan actual va con el chip «Tu plan».
  - **«Pagar tu plan»:** h2 en `--text-2xl` 800 y debajo el negocio que se paga (`ContextSwitcher` si tiene otros negocios propios); beneficios como `chip-income` con una línea; el período (`PeriodSwitch note={false}`) y la calculadora (`lead="bs"`: el total en Bs en `--text-4xl` 800); el cobro pendiente con anillo ámbar y su monto en 800; abajo, los tres pasos numerados y «Generar QR de pago» (a todo el ancho en el celular).
  - **Movimiento:** el cambio de período funde los precios (View Transitions), el total hace `tick` en Bs y US$, el cobro pendiente entra subiendo y las flechas de los plegables giran. Con movimiento reducido, nada se mueve.
- **Vista bloqueada** (`LockedPreview.astro`; en diálogos, `PaidPreview.tsx`): lo que es de un plan pago se ve, no solo se anuncia. Arriba, siempre legible, el candado, «Disponible en el plan X», qué aporta y el botón al plan, con el color del plan que lo incluye. Debajo, la misma interfaz con datos inventados (`src/data/plan-preview.ts`, nunca del negocio) y el rótulo «Ejemplo», apagada, desvanecida abajo y con `inert`.
- **Selector con menú** (`SelectMenu.astro` en páginas, `SelectMenu.tsx` en islas; misma pieza): cuando un `<select>` se queda corto (opciones con foto o datos, listas largas). Botón con aspecto de campo y lista pegada con buscador; la opción activa lleva fondo y barra ámbar a la izquierda. Cada opción y lo elegido se ven igual: foto o punto de color, nombre y una línea atenuada con lo que sirve para decidir (categoría, precio, stock escrito, sucursales). Lo usan Inventario (producto), el editor de producto (categoría) y el combo («Qué incluye»).
- **Catálogo** (`ProductCatalog.tsx`): arriba el buscador y, a su lado, el grupo para crear: «Agregar producto» (primario) y luego «Armar combo» e «Importar» (secundarios, con candado si son del plan Negocio); en el celular el primario ocupa la fila y los otros dos comparten la de abajo. Debajo, las píldoras de filtro y, al final de esa fila y siempre a la vista, «Editar categorías» en botón fantasma, junto a lo que administra.
- **Promociones** (`PromotionsManager.tsx`): arriba el resumen («N promociones · M valen hoy») y «Nueva promoción», el único botón primario. Dos secciones, «Activas» y «Desactivadas» (en pausa o vencidas), con h2 en `--text-2xl` 800 y el número. Cada tarjeta lleva el descuento como arte cuadrado de 4.5rem («−20%», «3x2», «Bs 8,00» en 800 sobre `--color-income-soft`, al 45 % si está desactivada), el nombre, el estado en chip con ícono y, en filas con ícono, cuándo vale, los productos y las sucursales. Las acciones van por peso: el interruptor «Activa / En pausa», «Editar» en secundario y «Borrar» en el menú «…». Una vencida cambia el interruptor por «Cambia las fechas para volver a usarla».
- **Cifras del día** (`.kpis`): tres columnas sin tarjetas, separadas por una línea `--color-border`; etiqueta en `--text-sm` 600 atenuada, valor en `--text-4xl` 800 y nota. A ≤900px quedan una debajo de otra.
- **Estante** (`.shelf-head`): título de sección con «Mostrar todo» (`.shelf-link`, `--text-sm` 700, atenuado) a la derecha.
- **Listas y tablas:** como una lista de canciones. El encabezado va sin fondo, en 600 atenuado y con una línea fina `--color-border` debajo; las filas no tienen borde y al pasar el mouse toman `--color-surface-hover` con las puntas redondeadas (0.375rem). Vale para `.table` y para `Table` de shadcn.
- **Modales:** borde `--color-border`, `--shadow-md`, fondo detrás negro al 60% y título en `--text-xl` 800.
- **Código de dos pasos** (`CodeInput.astro`): seis casillas con un «-» al medio (123-456), como en Authenticator. Es un solo input real transparente encima de ellas, para que pegar, autocompletar y el lector de pantalla funcionen; la casilla que toca lleva el anillo de foco. En `/auth/verificar` se envía solo al completar los seis dígitos.
- **Diálogos y avisos:** nunca `window.confirm` ni `window.alert`. En el celular (≤640px) el diálogo es una hoja que sube desde abajo y flota con 0.75rem de margen a los lados y abajo (sobre la barra del iPhone), radio 1.25rem y los botones apilados y pegados abajo; lo mismo en las islas React (`ui/dialog.tsx`). Todo `.modal` entra subiendo 0.75rem desde `scale(0.97)` con el fondo que se oscurece (220 ms, `cubic-bezier(0.2, 0.8, 0.2, 1)`) y sale en 160 ms; con movimiento reducido solo hay fundido. Para confirmar, `confirmDialog()` de `src/scripts/dialogs.ts` (o `data-confirm` en un formulario de `action-forms.ts`, con `data-confirm-label` y `data-danger`): el foco empieza en «Cancelar» y lo destructivo va en `.btn-danger`. Para los avisos sin un lugar en la página, `toast()`: una tarjeta flotante abajo a la derecha (encima de la barra del turno; arriba y al centro en el celular) con radio 0.875rem, un velo del tono que se desvanece hacia la derecha y, a la izquierda, el ícono del tono (`CircleCheck`, `TriangleAlert`, `Info`, `CircleAlert`, de `ToastIcons.astro`) en un círculo de su color suave: el tipo nunca se dice solo con color. Entra deslizándose desde la derecha (desde arriba en el celular). Los de éxito, aviso e información se van a los 6 s y una barra de 3 px abajo muestra cuánto les queda; se pausa con el mouse encima o con foco dentro. Los errores y los que llevan enlace no se van solos (WCAG 2.2.1). Se cierran con la «X» o con Escape. Con movimiento reducido, sin animación ni barra.

## Carga

`.skeleton` (en `global.css`) es un bloque entre `--color-surface-muted` y `--color-border` con un brillo que se desplaza; con movimiento reducido queda quieto. Se usa solo donde algo espera la red o la hidratación, nunca como adorno. Las variantes son `.skeleton-text` (una línea, ancho con `--w`) y `.skeleton-circle`.

- **Navegación en `/app`:** `src/scripts/nav-skeleton.ts` cambia `<main>` por el esqueleto de la página destino (`src/components/app/PageSkeleton.astro`) si la página tarda más de 150 ms. Todos empiezan con un encabezado del mismo tamaño y lugar que el de `PageHeader`, con un degradado neutro (`--color-surface-muted` → `--color-surface`) y una barra de título de 3rem. Las variantes son:
  - `dashboard`: resúmenes;
  - `table`: listas y formularios;
  - `grid`: catálogo e inventario;
  - `cards`: negocios y sucursales.
- **Gráficos:** `ChartContainer` muestra un esqueleto del mismo tamaño hasta montarse.
- **Fotos de productos, avatares y búsqueda de personas:** esqueleto mientras llegan.

## Landing (`/`)

Sigue el mundo de la app sin cargar `app-surface.css`: `site.css` define con scope `.landing` los botones en píldora (700, el primario a `scale(1.04)` al pasar el mouse), el encabezado fijo translúcido (con desenfoque donde se puede), `.eyebrow` (rótulo corto sobre cada h2, en el acento y con una raya: ancla cada bloque), `.plan-tag` (el plan de una función, o «Próximamente» con borde punteado) y las piezas de ejemplo compartidas (`.demo`, `.demo-head`, `.sample`, `.chip-*`, `.live-dot`). Más aire entre bloques (`--section-gap`); el índigo va en el botón principal, «En curso», los enlaces, los eyebrows y el cierre; los íconos van neutros.
- **Jerarquía:** tres niveles bien separados. h1 del hero en 800 hasta 4.5rem; h2 de cada bloque en 800 hasta 3.5rem; h3 de adentro en 800 entre `--text-3xl` y `--text-4xl`; los títulos de cada función, en 700 al tamaño del texto. Cada bloque tiene **una pieza principal que flota** (`--shadow-float`, sin borde: la cuenta del hero, el ejemplo del rubro, el turno encendido, la lista de sucursales); las demás llevan solo borde. El ritmo sale de alternar fondos de lado a lado (`--color-bg` / `--color-surface-muted`), y el hero lleva un halo del acento que comparte la celda de la tarjeta y se apaga antes de su borde (`closest-side`), así nunca se ve cortado.

- **Contenido:** solo lo que la app ya hace. Las listas viven en `src/data/landing.ts` (rubros y funciones, con su plan) y `src/data/faq.ts` (preguntas, que también arman el JSON-LD `FAQPage`); los precios salen de `src/data/plans.ts`.
- **Piezas de ejemplo:** superficie con borde fino (sin sombra; la sombra queda para lo que flota, como el aviso push), la forma de la app (arte del turno, cuenta del mostrador, filas de biblioteca, mesas, menú en miniatura) y siempre el rótulo «Ejemplo».
- **Recorrido** (un componente por bloque en `src/components/landing/`, cada uno con su h2): `Hero` (la oferta, tres datos y la cuenta del turno abierto) → `ByKind` (control segmentado por rubro: tienda, ropa americana, restaurante; sin JS, los tres paneles apilados) → `DayFlow` («Un día en el local»: tres turnos con piezas que se operan solas) → `Features` (funciones agrupadas en filas: vender y cobrar, controlar la caja, crecer; no una grilla de tarjetas iguales) → `BranchesGlance` (sucursales con el aviso push y lo que cambia con tu equipo) → `YourBrand` (tres menús en miniatura con `brandStyle()` real) → `PlansPreview` (las `PlanCard` de `/planes`, en mensual) → `Faq` (`<details>` nativo) → `Closing`.
- **Cierre:** panel del acento de lado a lado del contenido, con `--color-on-primary` encima y los botones invertidos.
- **Movimiento:** «Un día en el local» sigue al scroll en los dos sentidos (`landing.ts`): cada turno se enciende cuando la línea de lectura (60% de la pantalla) pasa su punto, la línea del día se rellena con el scroll (`--fill`) y la pieza de cada turno avanza encendida y se rebobina al apagarse (`demo-play.ts`); al subir, todo se deshace al revés. El turno actual (el último encendido, `is-current`) brilla como neón en su color: borde y halo en una capa `::after` que entra con un fundido y respira solo con opacidad; el punto del turno también brilla. El aviso push entra una vez al verse; los montos del hero cuentan desde 0. Sin JS o con movimiento reducido, todo ya está a la vista en su estado final.

## Páginas de acceso: «Pizarra del día»

`/auth/*` tiene su propio mundo, la pizarra de tiza del mostrador. El resto de la app no lo usa. Vive en `src/styles/auth.css`, que solo se activa con `<body class="auth-surface">` (lo pone `AuthLayout.astro`) y redefine los tokens de la app, así `.btn`, `.input`, `.field-*` y `.notice` se adaptan sin duplicar reglas.

- **Composición:** en escritorio, pizarra y formulario forman una sola pieza de hasta 78rem, centrada en la ventana (en pantallas anchas la pared sobra a los lados, no entre los dos; en pantallas altas la fila se centra en vertical y el botón de tema queda a la altura del borde de la pizarra). La pizarra va a la izquierda (`minmax(22rem, 37.5rem)`, marco de madera de 14px y sticky; se ajusta a la altura de la ventana hasta 60rem y nunca hace scroll: en pantallas de menos de 50rem de alto oculta primero la nota, la descripción y la caja registradora, y luego las filas de capacidades menos la primera; el saludo, la cuenta y la frase se quedan) y el formulario de 26.25rem a la derecha. A ≤960px la pizarra se vuelve una franja arriba con el logo y el saludo, con marco y textura pero sin repisa, trazos ni dibujos.
- **Material:** la pizarra (`src/components/auth/Board.astro`) es un objeto, no un rectángulo de color. Marco de madera con veta a lo largo de cada travesaño y bisel; pizarra con polvo de tiza (`--slate-grain`), borrones de borrador (`--chalk-dust`) y viñeta; renglones de tiza irregulares y cortados en lugar de bordes rectos; repisa abajo con una tiza blanca, una amarilla gastada y el borrador.
- **Trazos y dibujos:** SVG en línea con el filtro `#chalk-stroke` (borde rasposo y grano). Subrayado amarillo bajo el saludo, raya de suma y óvalo suelto alrededor de «cuadra», flecha antes de la nota y una caja registradora en el hueco junto a la cuenta. Los dibujos son decoración, nunca datos: no se dibujan cifras, montos ni gráficos. La caja registradora se borra si la pizarra es angosta (`@container`) o baja.
- **Pizarra:** solo contenido verdadero. Saludo según la hora de quien entra (`src/scripts/auth-board.ts`); la cuenta que hace la app escrita como en el mostrador, «ventas − gastos = caja cuadra», sin cifras; tres filas de capacidades (ventas y gastos por sucursal, cuadre por turno, empleados gratis) y la nota de la cuenta única. Ni fecha ni reloj: no le dicen nada nuevo a quien entra. Bajo la marca, la descripción fija «Tu negocio, bajo control. La caja del día, sin cuaderno ni calculadora.»; entre la cuenta y las filas, una frase que invita a la acción de cada página (prop `pitch` de `AuthLayout`). Las dos en tiza; la frase sin promesas que el producto no cumpla. Nunca se inventan cifras ni se adivina el turno.
- **Tiza:** `--font-chalk` (Cabin Sketch 700) solo dentro de la pizarra, en blanco `--chalk` y amarillo `--chalk-yellow` para el saludo y los valores. Las filas tienen la misma altura (`--board-row`) y los valores van alineados a la derecha.
- **Formulario:** Public Sans Variable (`--font-sans`) y controles web estándar. Etiquetas y ayudas en `--text-sm`, lo que se escribe en 16px y el título en `--text-3xl`. Los controles miden 2.5rem de alto (2.75rem con pantalla táctil), para que el registro entre en laptops pequeñas.
- **Acción principal:** en claro, fondo pizarra con texto amarillo; en oscuro, al revés (`--color-primary` / `--color-on-primary`).
- **Movimiento:** al cargar, la tiza se escribe de izquierda a derecha con una máscara (900ms, ease-out expo, escalonada) y enseguida se pasan los trazos con `stroke-dashoffset` (subrayado, raya de suma, óvalo, flecha, caja registradora; 300–800ms de retraso, la misma curva). Con `prefers-reduced-motion: reduce` no hay animación, y todo está visible por defecto.

| Token | Claro | Oscuro | Uso |
|---|---|---|---|
| `--color-bg` | `#EEF1EC` | `#121814` | Pared encalada |
| `--color-text` / `-muted` | `#18201C` / `#4B5650` | `#E9ECE6` / `#A9B3AC` | Texto |
| `--color-border-strong` | `#7F8B84` | `#66746B` | Bordes de inputs (≥3:1) |
| `--color-primary` / `--color-on-primary` | `#1F2B25` / `#F2CF5B` | `#F2CF5B` / `#1F2B25` | Botón principal |
| `--color-focus` | `#9A6800` | `#F2CF5B` | Foco, cursor y subrayado de enlaces |
| `--board` / `--board-frame` | `#1F2B25` / `#8B5E3C` | `#1F2B25` / `#6B4A30` | Pizarra y marco |
| `--chalk` / `--chalk-muted` / `--chalk-yellow` | `#ECEAE2` / `#C3C9C0` / `#F2CF5B` | igual | Tiza |


## Componentes de la app (shadcn)

- shadcn/ui (estilo new-york, Radix, Recharts) vive en `src/components/ui/`; las islas React de la app, en `src/components/app/`.
- El tema de shadcn está en `src/styles/app.css`: sus variables (`--background`, `--card`, `--primary`, `--border`, `--ring`…) apuntan a los tokens de `tokens.css`, así claro y oscuro salen de `light-dark()` como en el resto. `--card` es `--color-surface-muted`: las tarjetas son superficies elevadas sobre el panel.
- Colores de gráficos: `--chart-1..3` = turnos (mañana, tarde, noche), `--chart-4` = ingreso, `--chart-5` = gasto; las tortas por categoría usan `--color-branch-1..6`. Cada serie lleva leyenda con nombre y monto: nada solo con color.
- Tailwind se carga solo en `Layout.astro` (`/app/*`), junto con `app-surface.css`. La landing y `/auth/*` no lo usan.
