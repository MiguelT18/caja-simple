# Caja Simple

App web para llevar la caja de negocios pequeños con una o varias sucursales: ventas, gastos, productos, turnos y cuadre de caja. Astro 7 renderizado en el servidor (adaptador de Vercel), interfaz en español. Datos y autenticación en Supabase; las islas interactivas de `/app` usan React y shadcn/ui.

## Qué leer según la tarea

| Documento | Cuándo |
|---|---|
| `AGENTS.md` (este) | Siempre: mapa del código, comandos y convenciones. |
| [`PRODUCT.md`](PRODUCT.md) | Antes de decidir qué construir o cómo redactar: usuarios, propósito, voz, principios. |
| [`DESIGN.md`](DESIGN.md) | Antes de tocar UI: tokens, color, tipografía, íconos, navegación y el mundo de las páginas de acceso. |
| «SEO y Web Vitals» (abajo, en este archivo) | Siempre que toques algo que se ve o se carga en el navegador, sobre todo en las páginas públicas. |
| [`docs/modelo-de-datos.md`](docs/modelo-de-datos.md) | Antes de tocar `src/data/` o `/app/*`: persona → negocios → sucursales → inventario, roles y rutas. |
| [`docs/planes-de-suscripcion.md`](docs/planes-de-suscripcion.md) | Si tocas precios, planes o sus límites (`src/data/plans.ts`, migración `plan_limits`). |
| [`docs/plan-mvp.md`](docs/plan-mvp.md) | Antes de elegir qué construir: pendientes hacia el MVP, por prioridad. |
| [`docs/copias-de-seguridad.md`](docs/copias-de-seguridad.md) | Si tocas las copias (`.github/workflows/backup*.yml`, `scripts/backup/`) o hay que restaurar la base. |

No repitas en este archivo lo que ya dicen esos documentos. Enlázalos.

## Comandos

```sh
pnpm install
pnpm astro dev --background   # servidor de dev en segundo plano (no levanta las Edge Functions: corre también `pnpm fn:ideas`, abajo, en segundo plano; sin él, ideas con IA falla); también: pnpm astro dev stop | status | logs (con pnpm: un astro global de otra versión da 500 en todo)
pnpm build               # verificación mínima antes de dar algo por terminado
pnpm astro check         # tipos (usa TypeScript 6: astro check no soporta la 7)
pnpm test                # vitest: funciones puras (src/**/*.test.ts) y que planLimits coincida con las migraciones
```

Supabase: **se desarrolla y se prueba contra la base local** (Docker); la de producción solo recibe migraciones ya probadas. `astro dev` se niega a arrancar contra producción (guardia en `astro.config.mjs`; el motivo queda en `.astro/dev.log`).

```sh
pnpm db:start        # levanta Supabase local (la primera vez baja las imágenes). Studio: http://127.0.0.1:44323 · correos: :44324
pnpm db:status       # URL y claves locales: van en .env.development.local (ver .env.example)
pnpm db:reset        # base local desde cero: todas las migraciones + supabase/seed.sql (cuentas *@ejemplo.test, clave ejemplo123); al final reinicia PostgREST y Kong: si quedan los de antes, las consultas tardan o fallan con «An unexpected error occurred»
pnpm db:types        # tipos desde la base local → src/lib/database.types.ts
pnpm db:stop
pnpm fn:ideas        # Edge Functions en local (el edge runtime está apagado): ideas, send-push, send-invite, whatsapp. Siempre junto con `astro dev`, en otro proceso en segundo plano (`astro dev` no lo arranca). Después de `db:start` o `db:stop`, vuelve a levantarlo. Necesita GROQ_API_KEY en .env.functions.local
pnpm dlx supabase migration new <nombre>   # migración nueva; se prueba con db:reset, tests y la app en local
```

Producción (`.env`; `SUPABASE_DB_PASSWORD` es solo para la CLI). Solo cuando la migración ya funcionó en local:

```sh
pnpm dlx supabase db push --db-url "$DB_URL"                 # aplicarla
pnpm dlx supabase db advisors --db-url "$DB_URL"             # revisar seguridad y rendimiento
# DB_URL = postgresql://postgres.<ref>:$SUPABASE_DB_PASSWORD@aws-0-us-east-1.pooler.supabase.com:5432/postgres
```

Notificaciones push (Edge Function `send-push`; necesita `pnpm dlx supabase login` una vez). Las claves están en `.env`:

```sh
pnpm dlx supabase secrets set --project-ref <ref> VAPID_PUBLIC_KEY="$PUBLIC_VAPID_PUBLIC_KEY" VAPID_PRIVATE_KEY="$VAPID_PRIVATE_KEY" PUSH_WEBHOOK_SECRET="$PUSH_WEBHOOK_SECRET" VAPID_SUBJECT="mailto:<contacto>"
pnpm dlx supabase functions deploy send-push --project-ref <ref>
pnpm dlx supabase functions deploy send-invite --project-ref <ref>   # correo de invitación a quien no tiene cuenta (mismo secreto)
pnpm dlx supabase secrets set --project-ref <ref> META_APP_SECRET=… WA_VERIFY_TOKEN=… WA_GRAPH_VERSION=…
pnpm dlx supabase functions deploy whatsapp --project-ref <ref>      # webhook del asistente de WhatsApp (docs/modelo-de-datos.md › Asistente de WhatsApp)
pnpm dlx supabase functions deploy ideas --project-ref <ref>         # ideas para vender más con IA (docs/modelo-de-datos.md › Ideas con IA)
pnpm dlx supabase secrets set --project-ref <ref> GROQ_API_KEY=…   # clave de Groq (plan gratis) para `ideas` y `whatsapp`
pnpm dlx supabase secrets set --project-ref <ref> WA_AI_PROVIDER=claude   # solo con créditos de Anthropic: WhatsApp vuelve a Claude
```

La base llama a la función con la URL y el secreto guardados en Vault (`project_url`, `push_webhook_secret`); ver `docs/modelo-de-datos.md` › Tu cuenta.

No hay linter. Los tests cubren solo funciones puras; para la UI, compila y revisa la página en el navegador, en tema claro y oscuro y a 390px de ancho.

Errores en producción: `check()` (Actions) y el middleware escriben una línea JSON por error (`{"level":"error","source":…}`) en los logs de Vercel. Para guardarlos y recibir alertas, conecta un log drain en Vercel (Project › Settings › Log Drains).

## Mapa del código

```text
src/
├── pages/
│   ├── index.astro   # / (landing) · planes.astro: /planes
│   ├── app/          # la app con sesión: /app (Tus negocios), /app/cuenta, /app/novedades, /app/[negocio]/…, /app/[negocio]/sucursales/[sucursal]/… (ver docs/modelo-de-datos.md)
│   ├── auth/         # /auth/iniciar-sesion, /auth/crear-cuenta, /auth/verificar (código de la 2FA)
│   └── api/auth/     # login, signup, google, callback, verify, logout (endpoints de Supabase Auth)
├── content/novedades/ # notas de «Novedades» en Markdown (esquema en src/content.config.ts; quién las ve y cuáles son nuevas: src/lib/news.ts)
├── actions/          # Astro Actions: todas las escrituras de /app (validan con zod; RLS autoriza). index.ts las junta; un archivo por dominio (businesses, shifts, sales, products, employees, account) y shared.ts (validadores, errores, fotos)
├── middleware.ts     # cliente de Supabase por petición, sesión y protección de /app
├── layouts/
│   ├── Layout.astro      # app: <body class="app-surface">, Sidebar + <main> en paneles y, en una sucursal, la barra del turno
│   ├── SiteLayout.astro  # públicas (/ y /planes): encabezado y pie según haya sesión, estilos en styles/site.css
│   └── AuthLayout.astro  # acceso: <body class="auth-surface">, pizarra + formulario, carga auth-form.ts
├── components/       # Sidebar (con la biblioteca de sucursales), PageHeader (encabezado con degradado), ContextSwitcher, NotificationBell, UserCard, ThemeToggle, Logo, BaseHead; app/ = ShiftBar, MediaCard, BranchCard, Modal, FormInput, DateRangePicker (rango de días con hora opcional; RangeFilter lo usa)…; auth/ = pizarra y campos; landing/
├── data/
│   ├── queries.ts    # única entrada a los datos para las páginas: solo re-exporta los módulos de abajo
│   ├── session.ts    # sesión: perfil, negocios, rol y avisos (la carga el middleware)
│   ├── branch.ts · business.ts # contexto de una página de sucursal (y la barra del turno) / del negocio
│   ├── account.ts    # descargar tus datos (/app/cuenta/exportar)
│   ├── cash.ts       # cuentas puras: esperado en caja, estado de la caja, totales
│   ├── billing.ts    # cobro de planes: tipo de cambio del día, datos de pago y cobros del negocio
│   ├── shared.ts · mappers.ts · routes.ts # consultas comunes (movimientos, cierres, fotos firmadas) · filas → tipos · rutas de /app
│   ├── navigation.ts # enlaces del Sidebar según rol (agrega aquí las rutas nuevas de /app)
│   ├── types.ts      # tipos de dominio (Business, Branch, Product…)
│   └── plans.ts      # planes, precios en US$ y la cuenta a Bs (bsTotal)
├── lib/              # page-width.ts (ancho máximo de cada página de /app: DESIGN.md › Estructura), csv.ts (importar productos), supabase.ts (cliente de servidor), cache.ts (Redis de Upstash; opcional), mail.ts (correos para el equipo vía Resend; opcional), database.types.ts (generado), auth.ts, format.ts (dinero y texto), dates.ts (hora de Bolivia)
├── scripts/          # JS del navegador: auth-form.ts (validación y envío), action-forms.ts (formularios → Actions), sale-queue.ts (ventas sin conexión), nav-skeleton.ts (esqueleto al navegar en /app), auth-board.ts
└── styles/
    ├── tokens.css    # todos los valores de diseño; colores con light-dark()
    ├── global.css    # base y clases compartidas: .btn, .icon-btn, .input, .field-*, .notice, .num
    ├── app-surface.css # redefine los tokens y los controles solo bajo body.app-surface (mundo de /app)
    └── auth.css      # redefine los tokens solo bajo body.auth-surface
```

Fuera de `src/`: `scripts/release/` (notas de la versión actual para el aviso; lo usa `.github/workflows/announce-release.yml`), `supabase/migrations/` (esquema), `supabase/functions/` (`send-push` y `send-invite`, Edge Functions en Deno; excluidas del tsconfig) y `public/sw.js` + `public/manifest.webmanifest` + `public/offline.html` (avisos push, PWA y Vender sin conexión).

`/` (landing) y `/planes` (planes y precios) se renderizan con la sesión: sin ella invitan a crear cuenta; con ella llevan a `/app`. La dirección de diseño de la landing está en `.impeccable/surfaces/src-pages-index-astro.md`.

## Convenciones

- **Idioma:** la UI, los comentarios y los nombres de rutas van en español neutro con tuteo. Los identificadores de código van en inglés.
- **Respuestas en español (siempre):** todo agente responde a la persona en español: mensajes, resúmenes, preguntas, planes y explicaciones. También los mensajes de commit. Solo el código, los comandos y los textos citados de herramientas quedan como están.
- **Estilos:**
  - Usa solo `var(--…)` de `tokens.css`, nunca colores hex sueltos en los componentes.
  - El modo oscuro sale solo de `light-dark()`: no escribas bloques `@media (prefers-color-scheme)` para colores.
  - Usa los estilos `<style>` con scope de cada componente. Una clase va a `global.css` solo si la usan varios componentes.
- **Foco:** el anillo de foco es global (`:where(a, button):focus-visible` en `global.css`). No lo copies en cada componente.
- **Íconos:** usa `@lucide/astro`, con `size` y `stroke-width={1.75}`. Nada de SVG a mano, salvo el logo y la «G» de Google.
- **Scripts de cliente:** van en `<script>` dentro del componente, o en `src/scripts/` si los comparten varias páginas. Lee los mensajes de error y la configuración de atributos `data-*`.
- **Navegación en /app:** `Layout.astro` usa el `ClientRouter` de Astro: al navegar solo cambia el contenido y el Sidebar se conserva (`transition:persist`, con una clave por negocio y sucursal). Un `<script>` corre una sola vez por sesión, así que lo que busca elementos de la página va dentro de `onPage((signal) => …)` (o `onRegions`) de `src/scripts/refresh.ts`. Usa `signal` en los listeners de `window` o `document`, los intervalos y las conexiones. Lo que vive en el Sidebar se ata una vez por elemento (con un `WeakSet`). Para navegar desde código usa `navigate()` de `astro:transitions/client`, no `location.assign`. Vender (`registrar-venta`) entra y sale con la página entera.
- **Accesibilidad (no negociable):**
  - Texto con contraste WCAG AA en los dos temas.
  - Inputs de al menos 16px.
  - Nada se comunica solo con color.
  - `aria-*` correctos en los controles personalizados (popover, menú, toggles).
- **Versiones y novedades (obligatorio):** la app usa semver `x.y.z`; la versión es la de `package.json`. Todo cambio que la persona nota (cambia cómo se usa la app o la actualiza) lleva su nota en el mismo commit. La versión sube con calma, para que la app no parezca a medio hacer:
  - **Una versión por deploy, no por commit.** Compárala con la de producción (`git show origin/main:package.json`). Si `dev` ya va por delante, tu cambio **reutiliza esa versión** y solo la sube si su tipo es más alto que el del salto pendiente. Ejemplo: main en 1.0.0 y dev en 1.0.1 (parche); llega una función nueva → 1.1.0; llega otra → sigue en 1.1.0, con su propia nota.
  - **Mayor (x), casi nunca:** solo cuando la persona tiene que volver a aprender a usar una parte central de la app (vender, abrir y cerrar la caja, turnos, cuadre): el flujo se rehace de punta a punta, se quita una función que se usaba o se rediseña toda la app. Cambiar una opción, un orden, un campo o una pantalla suelta **no** es mayor. Ante la duda, menor. Si la subes, explica por qué en tu resumen.
  - **Menor (y):** función nueva o cambio visible en cómo funciona algo; el parche vuelve a 0. **Parche (z):** arreglo o mejora chica. Los retoques solo visuales (colores, espaciado, tipografía, degradados) no suben nada si ya hay un salto pendiente: solo suman su nota.
  - Lo que no se nota (refactor, docs, CI, tests) no sube la versión ni lleva nota.
  - La nota va en `src/content/novedades/AAAA-MM-DD-slug.md`: `title`, `date`, `summary` (una línea: franja y aviso), `para` (`todos`, `dueña` o `empleada`), `version` (la de `package.json` según la regla de arriba) y `tipo` (`nuevo`, `mejora` o `arreglo`). Varias notas pueden compartir versión.
  - El aviso «Salió la versión x.y.z» (campana y push, lleva a `/app/novedades#vx.y.z`) lo manda solo `.github/workflows/announce-release.yml` cuando termina el deploy a producción, una vez por versión. Si un deploy lleva varias versiones (p. ej. 0.4.4 y 0.5.0), sale un solo aviso con las notas de todas. El mismo workflow crea la etiqueta `v<versión>` en el commit desplegado. No crees avisos ni etiquetas a mano. En local: `DB_URL=… pnpm release:announce`.
  - `pnpm test` falla si `package.json` no coincide con la versión de la nota más nueva. Novedades guarda el historial por versión; la franja y el «Nuevo» del menú se apagan al verla (cookie `novedades-vistas`, con la versión).
- **Commit y push (automático, solo a `dev`):** al terminar **cualquier** tarea que cambie archivos (suba o no la versión, también docs), haz commit en la rama local `dev` y push a `origin/dev`, sin preguntar. Nunca quedan cambios tuyos sin commit.
  - Primero pasan `pnpm test`, `pnpm astro check` y `pnpm build` (si solo cambiaste docs o comentarios, no hace falta). Si algo falla, no hay commit: avisa qué falló.
  - Varios agentes trabajan a la vez en el mismo árbol: cada uno hace commit **solo de lo suyo** (`git add <rutas que tocaste>`, nunca `git add -A` ni `git commit -a`). Un archivo que tocaste va entero aunque otro agente también lo haya cambiado: lo suyo sale en tu commit y su commit lleva el resto; nunca descartes, reviertas ni pises cambios ajenos (`git checkout --`, `git restore`, `git stash`, `reset`). Lo ajeno que no tocaste queda para su agente; menciónalo al terminar.
  - Mensaje como los de `git log` (`feat(área): … (x.y.z)` si sube la versión; `docs(…)`, `fix(…)`, etc. si no).
  - Nunca `--force`. Si el push se rechaza, `git pull --rebase origin dev` y vuelve a intentar; si hay conflictos, para y avisa.
- **`main` y producción, solo cuando te lo pidan explícitamente** («fusiona a main», «pasa a producción»):
  1. Aplica las migraciones nuevas en producción **antes** del merge (`db push` y `db advisors`, ver Comandos): el código nuevo puede necesitar columnas que aún no existen. Antes, cada migración ya funcionó en local.
  2. Merge de `dev` en `main` (sin fast-forward forzado ni reescribir historia) y push a `origin/main`. Vercel despliega; el aviso y la etiqueta salen solos (`announce-release.yml`).
  3. Si hay Edge Functions cambiadas, despliégalas (ver Comandos) y dilo.
- **Datos falsos:** no inventes clientes, métricas ni testimonios. Si hace falta mostrar algo, rotúlalo como «Ejemplo».
- **Datos y permisos:** las páginas leen solo por `src/data/queries.ts` y escriben solo por `src/actions/`. La autorización real es RLS en la base (ver `docs/modelo-de-datos.md`): nunca la reemplaces con chequeos en el cliente. Cambios de esquema, siempre con una migración nueva. Toda tabla nueva lleva RLS y la política restrictiva «Exige la verificación en dos pasos» (`private.mfa_ok()`). Una función solo para planes pagos sigue el checklist de [`docs/planes-de-suscripcion.md`](docs/planes-de-suscripcion.md) › Límites en la app (en la base, con `private.effective_plan`).
- **Caché (Redis):** solo lo que cambia poco (sesión, catálogo, turnos, equipo, URLs firmadas), con clave por persona. Caja, stock y avisos nunca van a la caché. El middleware la invalida tras cada Action; si una Action nueva solo toca datos frescos, agrégala a `LIVE_ACTIONS` en `src/middleware.ts`. Ver `docs/modelo-de-datos.md` › Caché.
- **Componentes propios, no nativos:** donde exista un componente de la casa, úsalo en vez del control nativo. Listas para elegir: `SelectMenu` (con `scope` para acotar opciones según otro campo, `allowCustom` para aceptar lo escrito y `select:options` para opciones que cambian en el navegador; nunca `<select>` ni `<datalist>`; `FormInput options` ya lo usa). Campos: `FormInput`. Diálogos: `Modal`/`AppDialog`. Fechas: `DatePicker` (un día) y `DateRangePicker` (rango); nunca `type="date"`. Horas: `TimeInput` (`.astro` y `.tsx`; `FormInput type="time"` ya lo usa); nunca `type="time"`. Casillas y opciones: el `<input type="checkbox|radio">` real ya se dibuja con los tokens (`app.css`, capa base); con etiqueta, `Checkbox`. En islas React, los de `src/components/ui/`. Si no hay uno, créalo como componente reutilizable antes de usar el nativo. Funciona también en filas clonadas de un `<template>`: cambia `__i__` en `id`, `for` y `aria-*`, como hace Invitar en `empleados.astro`.
- **Formularios de /app:** en páginas Astro, `<form data-action="nombreDeLaAccion">` con `FormInput` y `Modal` (`src/components/app/`); en islas React, `actions.x()` directo.
- **Después de guardar, sin recargar:** marca con `data-region="nombre"` cada bloque de la página que muestra datos que cambian (totales, tablas, la isla, `PageHeader live`). `action-forms.ts` y las islas llaman a `refreshRegions()` (`src/scripts/refresh.ts`), que vuelve a pedir la página y cambia solo esas regiones; las islas conservan su estado y reciben los props nuevos. Un script que se ata a elementos al cargar usa `onRegions(init)`. `data-reload` (o `reload` en `Modal`) recarga entera: solo cuando cambia el Sidebar o la sesión.

## SEO y Web Vitals (siempre)

Toda tarea que toque una página, un layout, un componente visible, estilos, fuentes, imágenes o scripts de cliente cuida el SEO y las Core Web Vitals. La meta es el umbral «Bueno» de Google en el percentil 75, en móvil: **LCP ≤ 2,5 s**, **INP ≤ 200 ms** y **CLS ≤ 0,1**. En Lighthouse móvil: **Rendimiento ≥ 90** y **SEO, Accesibilidad y Buenas prácticas = 100** en las páginas públicas. Un cambio nunca empeora estas cifras sin decirlo y explicar por qué.

- **Qué se indexa:**
  - Las páginas públicas (`/`, `/planes`, `/privacidad`, `/terminos`) se indexan.
  - `/app/*`, `/auth/*`, `/api/*`, `/pantalla` y `/r/*` llevan `noindex` y quedan fuera del sitemap.
  - Una página pública nueva se agrega al sitemap y a los enlaces del pie.
- **Metadatos:**
  - Cada página pública tiene su propio `title` (≤ 60 caracteres, con la intención de búsqueda primero y «· Caja Simple» al final) y su `description` (120–155 caracteres), vía `SiteLayout`.
  - Lleva canonical absoluto, Open Graph (`og:title`, `og:description`, `og:url`, `og:image` 1200×630) y `twitter:card`. Todo sale de `BaseHead.astro`: no se escriben `<meta>` sueltos en las páginas.
- **Estructura:**
  - Un solo `<h1>` por página. Los encabezados van en orden (h2 → h3), sin saltar niveles para lograr un estilo.
  - Usa HTML semántico (`header`, `main`, `nav`, `section` con `aria-labelledby`, `footer`).
  - Los enlaces llevan texto que dice adónde van, nunca «clic aquí».
  - El texto importante para buscar se renderiza en el servidor, nunca solo con JS.
- **Datos estructurados:** JSON-LD (`Organization`, `WebSite`, `SoftwareApplication`, `FAQPage`) solo con datos verdaderos y los mismos que se ven en la página. Nunca calificaciones, reseñas ni cifras inventadas (ver «Datos falsos»).
- **LCP:**
  - Lo que se ve primero (título del hero y CTA) es HTML del servidor que no espera JS, fuentes ni datos lentos.
  - Una imagen grande arriba usa `<Image>` / `<Picture>` de `astro:assets` (AVIF/WebP, `width` y `height`), con `loading="eager"` y `fetchpriority="high"` solo en esa. Las demás van `lazy`.
  - En las páginas públicas no hay consultas lentas que bloqueen el render. Lo que depende de la base o de la sesión se cachea, o se resuelve después sin mover lo de arriba.
- **CLS:**
  - Toda imagen, iframe, video o embed tiene dimensiones o `aspect-ratio`.
  - Todo lo que aparece después (barra de promo, avisos, esqueletos, contadores) tiene su espacio reservado.
  - Nunca se inserta contenido encima de lo ya pintado.
  - Las animaciones usan solo `transform` y `opacity`, nunca `width`, `height`, `top` o `margin`.
- **INP:**
  - JS mínimo en las páginas públicas.
  - Islas solo si hacen falta, con `client:visible` o `client:idle` antes que `client:load`.
  - Los handlers hacen poco y ceden el hilo: el trabajo pesado va a `requestIdleCallback` / `scheduler.yield()` o a después de pintar.
  - Los listeners de scroll y toque son `passive`.
  - Nada de leer y escribir el layout en bucle.
- **Fuentes:** locales con `@fontsource` (nunca de un CDN externo), solo los pesos y subconjuntos que se usan, `font-display: swap` y `preload` solo de la que pinta arriba.
- **Terceros:** no se agregan scripts de terceros (analítica, chat, píxeles) sin pedirlo. Si se pide uno, va `defer`, `async` o después de la interacción.
- **Peso:** todo recurso nuevo de las páginas públicas (imagen, librería, fuente) justifica su tamaño. Revisa el peso del bundle tras `pnpm build`.
- **Cómo se verifica:**
  - Al cambiar una página pública, corre Lighthouse en modo móvil sobre esa página: en local, con `pnpm astro dev` solo como referencia de SEO y CLS; las cifras de rendimiento valen en el deploy de vista previa.
  - Al terminar, informa las cifras de antes y después (LCP, CLS, INP o TBT, y las puntuaciones). Si alguna empeora o no llega a la meta, dilo.

## Herramientas

`.impeccable/` es el estado de la herramienta de diseño Impeccable: mocks, revisiones y contratos de dirección por pantalla en `surfaces/`. No lo edites a mano. Lee el contrato de `surfaces/` antes de rediseñar esa pantalla.

## Astro

Documentación: https://docs.astro.build. Consulta la guía que corresponda antes de trabajar en:
[rutas y middleware](https://docs.astro.build/en/guides/routing/) ·
[componentes](https://docs.astro.build/en/basics/astro-components/) ·
[estilos](https://docs.astro.build/en/guides/styling/) ·
[colecciones de contenido](https://docs.astro.build/en/guides/content-collections/) ·
[i18n](https://docs.astro.build/en/guides/internationalization/)
