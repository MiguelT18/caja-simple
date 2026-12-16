// Notas para el aviso «Salió la versión x.y.z»: las de la versión actual (package.json) y las de las versiones intermedias
// que nunca se anunciaron (p. ej. una 0.4.4 que llegó a producción junto con la 0.5.0, en el mismo deploy).
// Uso: node scripts/release/notes.ts [versiones ya anunciadas, una por línea]
//   → imprime { version, notes: [{ para, summary }], also: [versiones intermedias] } para scripts/release/announce.sql.
// Lo corre .github/workflows/announce-release.yml tras cada deploy a producción; también `pnpm release:announce` en local.
import { readdirSync, readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { compareVersions } from "../../src/lib/news.ts";

const root = fileURLToPath(new URL("../../", import.meta.url));

export interface ReleaseNote {
  id: string;
  version: string;
  para: string;
  summary: string;
}

/** Frontmatter de cada nota de src/content/novedades/.
 * shortcut: lee solo claves planas de una línea (`clave: valor`), que es lo que usa el esquema; Astro valida el resto al compilar. */
export function readNotes(dir = `${root}src/content/novedades`): ReleaseNote[] {
  return readdirSync(dir)
    .filter((f) => f.endsWith(".md"))
    .map((f) => {
      const front = readFileSync(`${dir}/${f}`, "utf8").replaceAll("\r\n", "\n").match(/^---\n([\s\S]*?)\n---/)?.[1] ?? "";
      const data = Object.fromEntries(
        front.split("\n").flatMap((line) => {
          const m = line.match(/^(\w+):\s*(.*)$/);
          return m ? [[m[1], m[2].trim().replace(/^"(.*)"$/, "$1")]] : [];
        }),
      );
      return { id: f.replace(/\.md$/, ""), version: data.version ?? "", para: data.para ?? "todos", summary: data.summary ?? "" };
    });
}

export function appVersion(): string {
  return JSON.parse(readFileSync(`${root}package.json`, "utf8")).version;
}

/**
 * Lo que anuncia un deploy de `version`: sus notas y las de las versiones posteriores a la última anunciada (`announced`),
 * en un solo aviso. Las viejas que quedaron atrás de la última anunciada no se anuncian ahora: serían avisos atrasados.
 * Sin nada anunciado (una base nueva), solo la actual.
 * Las más nuevas primero y, en cada versión, las de un rol antes que las de todos (el aviso muestra la primera que le toca a cada persona).
 */
export function releaseAnnouncement(notes: ReleaseNote[], version: string, announced: string[]) {
  const last = announced.toSorted(compareVersions).at(-1);
  const versions = [...new Set(notes.map((n) => n.version))].filter(
    (v) => v === version || (last !== undefined && compareVersions(v, version) < 0 && compareVersions(v, last) > 0),
  );
  return {
    version,
    notes: notes
      .filter((n) => versions.includes(n.version))
      .toSorted((a, b) => compareVersions(b.version, a.version) || Number(a.para === "todos") - Number(b.para === "todos") || b.id.localeCompare(a.id))
      .map(({ para, summary }) => ({ para, summary })),
    also: versions.filter((v) => v !== version).toSorted(compareVersions),
  };
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const version = appVersion();
  const announced = (process.argv[2] ?? "").split(/\s+/).filter(Boolean);
  const notes = readNotes();
  if (!notes.some((n) => n.version === version)) {
    console.error(`No hay notas en src/content/novedades/ para la versión ${version}.`);
    process.exit(1);
  }
  console.log(JSON.stringify(releaseAnnouncement(notes, version, announced)));
}
