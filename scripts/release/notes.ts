// Notas de la versión actual (package.json) para el aviso «Salió la versión x.y.z».
// Uso: node scripts/release/notes.ts → imprime { version, notes: [{ para, summary }] } para private.announce_release.
// Lo corre .github/workflows/announce-release.yml tras cada deploy a producción; también `pnpm release:announce` en local.
import { readdirSync, readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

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
      const front = readFileSync(`${dir}/${f}`, "utf8").match(/^---\n([\s\S]*?)\n---/)?.[1] ?? "";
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

if (import.meta.url === `file://${process.argv[1]}`) {
  const version = appVersion();
  const notes = readNotes()
    .filter((n) => n.version === version)
    // Las de un rol primero: el aviso muestra la primera que le toca a cada persona.
    .toSorted((a, b) => Number(a.para === "todos") - Number(b.para === "todos") || b.id.localeCompare(a.id))
    .map(({ para, summary }) => ({ para, summary }));
  if (!notes.length) {
    console.error(`No hay notas en src/content/novedades/ para la versión ${version}.`);
    process.exit(1);
  }
  console.log(JSON.stringify({ version, notes }));
}
