// Línea base de rendimiento: entra con una cuenta de ejemplo, pide cada página N veces y lee Server-Timing.
// Imprime p50/p95/p99 del total y de cada tramo (db, auth, session, page, redis…) por ruta.
// Uso (con `pnpm astro dev` y Supabase local): node scripts/perf/pages.mjs [veces=30]
// Variables: PERF_BASE (http://localhost:4321), PERF_EMAIL, PERF_PASSWORD, PERF_PAGES (rutas separadas por coma).
const base = process.env.PERF_BASE ?? "http://localhost:4321";
const runs = Number(process.argv[2] ?? 30);
const pages = (
  process.env.PERF_PAGES ??
  [
    "/app/ejemplo-tienda",
    "/app/ejemplo-tienda/sucursales/ejemplo-centro/registrar-venta",
    "/app/ejemplo-tienda/sucursales/ejemplo-centro/ventas",
    "/app/ejemplo-tienda/sucursales/ejemplo-centro/turnos",
    "/app/ejemplo-tienda/sucursales/ejemplo-centro",
  ].join(",")
).split(",");

const form = new FormData();
form.set("email", process.env.PERF_EMAIL ?? "duena@ejemplo.test");
form.set("password", process.env.PERF_PASSWORD ?? "ejemplo123");
const login = await fetch(`${base}/api/auth/login`, { method: "POST", body: form, redirect: "manual" });
const cookie = login.headers
  .getSetCookie()
  .map((c) => c.split(";")[0])
  .join("; ");
if (!cookie) throw new Error(`No se pudo entrar (HTTP ${login.status}).`);

const pct = (xs, p) => {
  const s = [...xs].sort((a, b) => a - b);
  return s[Math.min(s.length - 1, Math.ceil((p / 100) * s.length) - 1)];
};
/** «db;dur=12.3;desc="9 llamadas", total;dur=40» → { db: { ms, n }, total: { ms, n } } */
const parse = (header) =>
  Object.fromEntries(
    (header ?? "")
      .split(",")
      .filter(Boolean)
      .map((part) => {
        const [name, ...attrs] = part.trim().split(";");
        const dur = Number(attrs.find((a) => a.startsWith("dur="))?.slice(4) ?? 0);
        const n = Number(attrs.find((a) => a.startsWith("desc="))?.match(/\d+/)?.[0] ?? 1);
        return [name, { ms: dur, n }];
      }),
  );

for (const path of pages) {
  const samples = [];
  for (let i = 0; i < runs + 2; i++) {
    const res = await fetch(base + path, { headers: { cookie }, redirect: "manual" });
    await res.arrayBuffer();
    if (res.status !== 200) throw new Error(`${path}: HTTP ${res.status}`);
    if (i >= 2) samples.push(parse(res.headers.get("server-timing"))); // las 2 primeras calientan la caché
  }
  const spans = [...new Set(samples.flatMap(Object.keys))];
  console.log(`\n${path}  (${runs} veces)`);
  console.log("tramo".padEnd(10), "p50".padStart(8), "p95".padStart(8), "p99".padStart(8), "llamadas".padStart(9));
  for (const span of spans.sort((a, b) => (a === "total" ? 1 : b === "total" ? -1 : 0))) {
    const ms = samples.map((s) => s[span]?.ms ?? 0);
    const n = pct(
      samples.map((s) => s[span]?.n ?? 0),
      50,
    );
    console.log(span.padEnd(10), ...[50, 95, 99].map((p) => pct(ms, p).toFixed(1).padStart(8)), String(n).padStart(9));
  }
}
