// Color del negocio: una paleta curada (no un selector libre) para que todo color cumpla el contraste en los dos temas
// (lo prueba brand.test.ts). Cada color tiene dos papeles: relleno (botones, píldoras, degradados: --color-brand) y
// tono legible (texto, íconos, bordes y foco: --color-primary). Ver DESIGN.md › Color del negocio.

// Tonos repartidos por la rueda (OKLCH, cada ~35°) para que no se confundan entre sí. `light` y `dark` son el tono
// legible; en claro, el relleno es ese mismo tono con texto blanco, salvo los colores naturalmente luminosos (`fill`),
// que se rellenan brillantes con texto oscuro (oscurecidos para aguantar blanco se ven café o apagados). En oscuro,
// el relleno es `dark` con texto oscuro. Grafito es el neutro, para marcas en blanco y negro.
// Violeta va a ~322° (morado rojizo) para no confundirse con el índigo de Caja Simple (~277°) ni con el turno noche (~297°).
export const brandColors = [
  { key: "ambar", label: "Ámbar", light: "#9c4708", dark: "#f0a04b", fill: "#f5a524" },
  { key: "rojo", label: "Rojo", light: "#ca0221", dark: "#ff6b65" },
  { key: "fucsia", label: "Fucsia", light: "#be048a", dark: "#ff5dc4" },
  { key: "violeta", label: "Violeta", light: "#ad01c3", dark: "#d96fea" },
  { key: "azul", label: "Azul", light: "#124fff", dark: "#6a99fe" },
  { key: "celeste", label: "Celeste", light: "#046d98", dark: "#02a5e4", fill: "#2bb8f0" },
  { key: "turquesa", label: "Turquesa", light: "#02736e", dark: "#05ada7", fill: "#17c3bc" },
  { key: "verde", label: "Verde", light: "#017634", dark: "#03b353" },
  { key: "lima", label: "Lima", light: "#536f04", dark: "#81a904", fill: "#a6cb12" },
  { key: "grafito", label: "Grafito", light: "#5b6777", dark: "#8f9dae" },
] as const;

export type BrandColor = (typeof brandColors)[number]["key"];
export const brandKeys = brandColors.map((c) => c.key) as [BrandColor, ...BrandColor[]];

const find = (key: string | undefined) => brandColors.find((c) => c.key === key) ?? brandColors[0];

/** Texto oscuro sobre un relleno claro (--color-on-primary en oscuro). */
const INK = "#1f1a17";

/** El tono legible, para un `--art` o un `color:` (MediaCard de «Tus negocios»). */
export const brandColor = (key?: string) => {
  const c = find(key);
  return `light-dark(${c.light}, ${c.dark})`;
};

/** Relleno de cada tema y el color del texto que va encima. */
export function brandFill(key?: string) {
  const c = find(key);
  const fill = "fill" in c ? c.fill : undefined;
  return { light: fill ?? c.light, dark: c.dark, onLight: fill ? INK : "#ffffff", onDark: INK };
}

// --- OKLab: los neutros se generan con el tono del color (misma claridad en todos, así el contraste no cambia). ---

/** sRGB (0–255) → OKLab. */
export function oklab([r, g, b]: [number, number, number]): [number, number, number] {
  const lin = (c: number) => ((c /= 255) <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4);
  const [R, G, B] = [lin(r), lin(g), lin(b)];
  const l = Math.cbrt(0.4122214708 * R + 0.5363325363 * G + 0.0514459929 * B);
  const m = Math.cbrt(0.2119034982 * R + 0.6806995451 * G + 0.1073969566 * B);
  const s = Math.cbrt(0.0883024619 * R + 0.2817188376 * G + 0.6299787005 * B);
  return [
    0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s,
    1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s,
    0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s,
  ];
}

function oklchHex(L: number, C: number, h: number) {
  const [a, b] = [C * Math.cos(h), C * Math.sin(h)];
  const l = (L + 0.3963377774 * a + 0.2158037573 * b) ** 3;
  const m = (L - 0.1055613458 * a - 0.0638541728 * b) ** 3;
  const s = (L - 0.0894841775 * a - 1.291485548 * b) ** 3;
  const gamma = (c: number) => (c <= 0.0031308 ? 12.92 * c : 1.055 * c ** (1 / 2.4) - 0.055);
  return (
    "#" +
    [
      4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s,
      -1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s,
      -0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s,
    ]
      .map((c) => Math.round(Math.min(1, Math.max(0, gamma(c))) * 255).toString(16).padStart(2, "0"))
      .join("")
  );
}

/** Neutros de /app: [claridad, croma] en claro y en oscuro (el suelo, el panel, las superficies y los bordes). */
const neutrals = {
  "--color-bg": [[0.918, 0.026], [0.145, 0.02]],
  "--color-surface": [[0.993, 0.005], [0.19, 0.018]],
  "--color-surface-muted": [[0.962, 0.016], [0.235, 0.022]],
  "--color-surface-hover": [[0.928, 0.026], [0.275, 0.028]],
  "--color-border": [[0.908, 0.028], [0.27, 0.028]],
  "--color-border-strong": [[0.6, 0.04], [0.57, 0.036]],
  "--scrollbar-thumb": [[0.81, 0.038], [0.36, 0.034]],
  "--scrollbar-thumb-hover": [[0.69, 0.042], [0.47, 0.034]],
} as const;

/** Los neutros de un color, en hex. Grafito casi no tiene croma, así que los suyos quedan casi grises. */
export function brandNeutrals(key?: string) {
  const c = find(key);
  const [, a, b] = oklab(c.light.match(/\w\w/g)!.map((x) => parseInt(x, 16)) as [number, number, number]);
  const hue = Math.atan2(b, a);
  const strength = Math.min(1, Math.hypot(a, b) / 0.12);
  return Object.fromEntries(
    Object.entries(neutrals).map(([name, [light, dark]]) => [
      name,
      { light: oklchHex(light[0], light[1] * strength, hue), dark: oklchHex(dark[0], dark[1] * strength, hue) },
    ]),
  ) as Record<keyof typeof neutrals, { light: string; dark: string }>;
}

// En sRGB (no oklab) para que brand.test.ts calcule lo mismo que pinta el navegador.
const mix = (color: string, p: number, base: string) => `color-mix(in srgb, ${color} ${p}%, ${base})`;

/** Cuánto color lleva el fondo suave y cuánto se mueve el relleno al pasar el mouse (brand.test.ts usa lo mismo). */
export const softMix = (onFill: string) => ({
  // Un relleno brillante (texto oscuro) tiñe poco y admite más; uno intenso, menos.
  light: { p: onFill === "#ffffff" ? 10 : 18, base: "#ffffff" },
  dark: { p: 18, base: "#161311" },
});
export const hoverMix = (onFill: string) => (onFill === "#ffffff" ? { p: 82, base: "#000000" } : { p: 90, base: "#000000" });

/** Variables para el `style` de <body>: el color del negocio y los neutros de /app con su tono. */
export function brandStyle(key?: string) {
  const c = find(key);
  const fill = brandFill(key);
  const hover = hoverMix(fill.onLight);
  const soft = softMix(fill.onLight);
  return [
    `--color-primary: light-dark(${c.light}, ${c.dark})`,
    `--color-focus: light-dark(${c.light}, ${c.dark})`,
    `--color-primary-soft: light-dark(${mix(fill.light, soft.light.p, soft.light.base)}, ${mix(fill.dark, soft.dark.p, soft.dark.base)})`,
    `--color-brand: light-dark(${fill.light}, ${fill.dark})`,
    `--color-brand-hover: light-dark(${mix(fill.light, hover.p, hover.base)}, ${mix(fill.dark, 82, "#ffffff")})`,
    `--color-on-brand: light-dark(${fill.onLight}, ${fill.onDark})`,
    ...Object.entries(brandNeutrals(key)).map(([name, v]) => `${name}: light-dark(${v.light}, ${v.dark})`),
  ].join("; ");
}
