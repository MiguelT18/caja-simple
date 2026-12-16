import { readdirSync, readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { brandColors, brandFill, brandNeutrals, hoverMix, softMix } from "./brand";

// Contraste WCAG entre dos #rrggbb.
const lum = (hex: string) => {
  const [r, g, b] = hex.match(/\w\w/g)!.map((h) => parseInt(h, 16) / 255).map((v) => (v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4));
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
};
const contrast = (a: string, b: string) => {
  const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p);
  return (x + 0.05) / (y + 0.05);
};

// color-mix(in srgb, a p%, b), como en brandStyle.
const mix = (a: string, b: string, p: number) =>
  "#" + [0, 1, 2].map((i) => Math.round((parseInt(a.slice(1 + 2 * i, 3 + 2 * i), 16) * p + parseInt(b.slice(1 + 2 * i, 3 + 2 * i), 16) * (100 - p)) / 100).toString(16).padStart(2, "0")).join("");

// --color-text y --color-text-muted de app-surface.css.
const themes = [
  { theme: "light", text: "#1a1613", muted: "#5c544c" },
  { theme: "dark", text: "#f5f1ec", muted: "#b3a99e" },
] as const;

describe("paleta del negocio", () => {
  it.each(brandColors)("$label cumple AA en los dos temas", ({ key, light, dark }) => {
    const neutrals = brandNeutrals(key);
    const fill = brandFill(key);
    for (const { theme, text, muted } of themes) {
      const tone = theme === "light" ? light : dark;
      const surfaces = (["--color-bg", "--color-surface", "--color-surface-muted", "--color-surface-hover"] as const).map((n) => neutrals[n][theme]);
      for (const bg of surfaces) {
        expect(contrast(text, bg), `texto sobre ${bg}`).toBeGreaterThanOrEqual(4.5);
        expect(contrast(muted, bg), `texto atenuado sobre ${bg}`).toBeGreaterThanOrEqual(4.5);
      }
      // El tono como texto: panel, superficie elevada y su fondo suave.
      const soft = mix(theme === "light" ? fill.light : fill.dark, softMix(fill.onLight)[theme].base, softMix(fill.onLight)[theme].p);
      for (const bg of [neutrals["--color-surface"][theme], neutrals["--color-surface-muted"][theme], soft]) {
        expect(contrast(tone, bg), `color como texto sobre ${bg}`).toBeGreaterThanOrEqual(4.5);
      }
      // El borde de los campos se distingue del panel.
      expect(contrast(neutrals["--color-border-strong"][theme], neutrals["--color-surface"][theme])).toBeGreaterThanOrEqual(3);
      // Texto del botón sobre el relleno, también al pasar el mouse.
      const bg = theme === "light" ? fill.light : fill.dark;
      const on = theme === "light" ? fill.onLight : fill.onDark;
      const hover = theme === "light" ? hoverMix(fill.onLight) : { p: 82, base: "#ffffff" };
      expect(contrast(on, bg), "texto sobre el relleno").toBeGreaterThanOrEqual(4.5);
      expect(contrast(on, mix(bg, hover.base, hover.p)), "texto sobre el relleno al pasar").toBeGreaterThanOrEqual(4.5);
    }
  });

  it("las claves son únicas y la primera es el ámbar de siempre", () => {
    expect(new Set(brandColors.map((c) => c.key)).size).toBe(brandColors.length);
    expect(brandColors[0].key).toBe("ambar");
  });

  it("la base acepta exactamente los colores de la paleta", () => {
    const dir = "supabase/migrations";
    const sql = readdirSync(dir).sort().map((f) => readFileSync(`${dir}/${f}`, "utf8")).join("\n");
    const checks = [...sql.matchAll(/check \(color in \(([^)]*)\)\)/g)].map((m) => m[1]);
    expect(checks.at(-1)!.split(",").map((k) => k.trim().replace(/'/g, ""))).toEqual(brandColors.map((c) => c.key));
  });
});
