// Novedades de la app (src/content/novedades/): quién ve cada nota, cuáles son nuevas para la persona y su versión.

export type Audience = "todos" | "dueña" | "empleada";

/** Cookie con la versión (x.y.z) más nueva que la persona ya vio. La escriben la página y la franja. */
export const NEWS_SEEN_COOKIE = "novedades-vistas";

const SEMVER = /^(\d+)\.(\d+)\.(\d+)$/;

interface Note {
  id: string;
  date: string;
  para: Audience;
  version: string;
}

/** Compara versiones x.y.z: negativo si a es anterior a b, 0 si son iguales, positivo si es posterior. */
export function compareVersions(a: string, b: string) {
  const [x, y] = [a, b].map((v) => (SEMVER.exec(v) ?? []).slice(1).map(Number));
  for (let i = 0; i < 3; i++) if (x[i] !== y[i]) return (x[i] ?? 0) - (y[i] ?? 0);
  return 0;
}

/** Las notas para sus roles, de la versión más nueva a la más vieja. «dueña» si tiene un negocio propio; «empleada» si trabaja en alguno. */
export function notesFor<T extends Note>(notes: T[], roles: { owner: boolean; employee: boolean }) {
  return notes
    .filter((n) => n.para === "todos" || (n.para === "dueña" && roles.owner) || (n.para === "empleada" && roles.employee))
    .toSorted((a, b) => compareVersions(b.version, a.version) || b.date.localeCompare(a.date) || b.id.localeCompare(a.id));
}

/** Las que no vio (la lista ya ordenada). Sin cookie válida, solo la más nueva: una cuenta recién creada no recibe todo el historial. */
export function unseenNotes<T extends Note>(sorted: T[], seen?: string) {
  if (!seen || !SEMVER.test(seen)) return sorted.slice(0, 1);
  return sorted.filter((n) => compareVersions(n.version, seen) > 0);
}

/** Las notas ya ordenadas, juntas por versión; `date` es la de su nota más reciente. */
export function groupByVersion<T extends Note>(sorted: T[]) {
  const groups: { version: string; date: string; notes: T[] }[] = [];
  for (const n of sorted) {
    const last = groups.at(-1);
    if (last?.version === n.version) last.notes.push(n);
    else groups.push({ version: n.version, date: n.date, notes: [n] });
  }
  return groups;
}
