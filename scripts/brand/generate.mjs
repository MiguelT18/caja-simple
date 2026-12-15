// Genera los archivos de marca de public/ a partir del logo (la caja con el check) y del color de la marca.
// Uso: node scripts/brand/generate.mjs
// Con CHROME_PATH (Chrome o Edge) también genera public/og.png, que necesita la fuente Plus Jakarta Sans:
//   CHROME_PATH="C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe" node scripts/brand/generate.mjs
// El color sale de tokens.css (--color-logo): si cambia allí, cámbialo aquí y vuelve a correrlo.
import { execFileSync } from "node:child_process";
import { mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { pathToFileURL } from "node:url";

// sharp viene con Astro; con pnpm no está en la raíz de node_modules, así que se resuelve desde astro.
const require = createRequire(import.meta.url);
const sharp = createRequire(require.resolve("astro/package.json"))("sharp");

const BRAND = { light: "#4338CA", dark: "#A5B4FC", ink: "#14161A", bg: "#F8F9FB", soft: "#EEF0FF", muted: "#5A616C" };

// El trazo del logo en un cuadro de 32×32 (el mismo de src/components/Logo.astro).
const glyph = (stroke) =>
  `<g fill="none" stroke="${stroke}" stroke-width="3" stroke-linecap="round" stroke-linejoin="round">` +
  `<path d="M8.5 13.5v7.5a4 4 0 0 0 4 4h7a4 4 0 0 0 4-4v-3.5"/><path d="M12.5 15.5l3.5 3.5 8.5-10.5"/></g>`;

/** Logo cuadrado. `radius` 8 es el de la marca; 0 para los íconos que el sistema recorta (iPhone, maskable). */
const logoSvg = ({ size = 32, radius = 8, scale = 1 } = {}) => {
  const offset = 16 * (1 - scale);
  return (
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 32 32" width="${size}" height="${size}">` +
    `<rect width="32" height="32" rx="${radius}" fill="${BRAND.light}"/>` +
    `<g transform="translate(${offset} ${offset}) scale(${scale})">${glyph("#FFFFFF")}</g></svg>`
  );
};

const write = (file, data) => {
  writeFileSync(file, data);
  console.log("  ", file);
};

const png = async (svg, file) => write(file, await sharp(Buffer.from(svg)).png({ compressionLevel: 9 }).toBuffer());

console.log("Archivos de marca:");

// SVG: favicon (con el índigo claro en tema oscuro) y logo.
write(
  "public/favicon.svg",
  `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 32 32"><style>.bg{fill:${BRAND.light}}.fg{stroke:#fff}` +
    `@media (prefers-color-scheme:dark){.bg{fill:${BRAND.dark}}.fg{stroke:${BRAND.ink}}}</style>` +
    `<rect class="bg" width="32" height="32" rx="8"/>${glyph("currentColor").replace('stroke="currentColor"', 'class="fg"')}</svg>`,
);
write("public/brand/logo.svg", logoSvg());

// El wordmark trae «Caja Simple» a trazos: solo se cambia el color del cuadrado.
// El primer fill es el cuadrado; el segundo, el texto.
const wordmark = readFileSync("public/brand/logo-wordmark.svg", "utf8")
  .replace(/fill="#[0-9A-Fa-f]{6}"/, `fill="${BRAND.light}"`)
  .replace(/(<path transform[^>]*?)fill="#[0-9A-Fa-f]{6}"/, `$1fill="${BRAND.ink}"`);
write("public/brand/logo-wordmark.svg", wordmark);
await png(wordmark.replace('width="223" height="48"', 'width="892" height="192"'), "public/brand/logo-wordmark.png");

// PNG: logo, íconos de la PWA (el maskable deja el trazo dentro de la zona segura) y el del iPhone (sin radio: iOS lo recorta).
await png(logoSvg({ size: 512 }), "public/brand/logo-512.png");
await png(logoSvg({ size: 512 }), "public/icons/icon-512.png");
await png(logoSvg({ size: 192 }), "public/icons/icon-192.png");
await png(logoSvg({ size: 512, radius: 0, scale: 0.78 }), "public/icons/maskable-512.png");
await png(logoSvg({ size: 180, radius: 0 }), "public/icons/apple-touch-icon.png");

// favicon.ico: un PNG de 32×32 dentro del contenedor ICO.
const ico32 = await sharp(Buffer.from(logoSvg({ size: 32 }))).png().toBuffer();
const header = Buffer.alloc(22);
header.writeUInt16LE(0, 0); // reservado
header.writeUInt16LE(1, 2); // tipo: ícono
header.writeUInt16LE(1, 4); // una imagen
header.writeUInt8(32, 6); // ancho
header.writeUInt8(32, 7); // alto
header.writeUInt16LE(1, 10); // planos
header.writeUInt16LE(32, 12); // bits por píxel
header.writeUInt32LE(ico32.length, 14);
header.writeUInt32LE(22, 18); // dónde empieza la imagen
write("public/favicon.ico", Buffer.concat([header, ico32]));

// og.png (1200×630): logo, nombre y lema sobre el fondo de la landing. Se dibuja en el navegador por la fuente.
const chrome = process.env.CHROME_PATH;
if (!chrome) {
  console.log("Sin CHROME_PATH: public/og.png queda como estaba.");
} else {
  const font = pathToFileURL(
    join(
      createRequire(import.meta.url).resolve("@fontsource-variable/plus-jakarta-sans/package.json"),
      "../files/plus-jakarta-sans-latin-wght-normal.woff2",
    ),
  ).href;
  const dir = mkdtempSync(join(tmpdir(), "caja-og-"));
  const html = join(dir, "og.html");
  writeFileSync(
    html,
    `<!doctype html><html><head><meta charset="utf-8"><style>
@font-face{font-family:Jakarta;src:url(${font}) format("woff2");font-weight:200 800}
html,body{margin:0;width:1200px;height:630px;overflow:hidden}
body{display:grid;place-items:center;background:${BRAND.bg};font-family:Jakarta,sans-serif;position:relative}
.glow{position:absolute;right:-180px;top:-260px;width:760px;height:760px;border-radius:50%;
  background:radial-gradient(circle,${BRAND.soft} 0%,${BRAND.soft} 45%,transparent 70%)}
.row{position:relative;display:flex;align-items:center;gap:44px}
.row svg{width:168px;height:168px}
h1{margin:0;font-size:96px;font-weight:800;letter-spacing:-0.035em;line-height:1;color:${BRAND.ink}}
p{margin:14px 0 0;font-size:40px;font-weight:600;letter-spacing:-0.01em;color:${BRAND.muted}}
</style></head><body><div class="glow"></div><div class="row">${logoSvg()}<div><h1>Caja Simple</h1>
<p>Tu negocio, bajo control.</p></div></div></body></html>`,
  );
  const shot = join(dir, "og.png");
  execFileSync(chrome, [
    "--headless=new",
    "--disable-gpu",
    "--hide-scrollbars",
    "--allow-file-access-from-files",
    "--virtual-time-budget=3000",
    "--window-size=1200,630",
    `--screenshot=${shot}`,
    pathToFileURL(html).href,
  ]);
  write("public/og.png", await sharp(shot).png({ compressionLevel: 9 }).toBuffer());
}
