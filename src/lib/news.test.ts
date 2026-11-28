import { describe, expect, it } from "vitest";
import { appVersion, readNotes } from "../../scripts/release/notes";
import { compareVersions, groupByVersion, notesFor, unseenNotes, type Audience } from "./news";

const note = (id: string, version: string, date: string, para: Audience = "todos") => ({ id, version, date, para });
const notes = [
  note("a", "0.1.0", "2026-10-01"),
  note("b", "0.10.0", "2026-11-28", "dueña"),
  note("c", "0.2.1", "2026-11-15", "empleada"),
  note("d", "0.2.1", "2026-11-16"),
];

describe("compareVersions", () => {
  it("compara número por número, no como texto", () => {
    expect(compareVersions("0.10.0", "0.9.9")).toBeGreaterThan(0);
    expect(compareVersions("1.0.0", "0.99.99")).toBeGreaterThan(0);
    expect(compareVersions("0.2.1", "0.2.1")).toBe(0);
    expect(compareVersions("0.2.0", "0.2.1")).toBeLessThan(0);
  });
});

describe("notesFor", () => {
  it("filtra por rol y ordena por versión, luego por fecha", () => {
    expect(notesFor(notes, { owner: true, employee: false }).map((n) => n.id)).toEqual(["b", "d", "a"]);
    expect(notesFor(notes, { owner: false, employee: true }).map((n) => n.id)).toEqual(["d", "c", "a"]);
    expect(notesFor(notes, { owner: true, employee: true }).map((n) => n.id)).toEqual(["b", "d", "c", "a"]);
    expect(notesFor(notes, { owner: false, employee: false }).map((n) => n.id)).toEqual(["d", "a"]);
  });
});

describe("unseenNotes", () => {
  const sorted = notesFor(notes, { owner: true, employee: true });
  it("sin cookie, dañada o con la fecha de antes, solo la más nueva", () => {
    expect(unseenNotes(sorted).map((n) => n.id)).toEqual(["b"]);
    expect(unseenNotes(sorted, "basura").map((n) => n.id)).toEqual(["b"]);
    expect(unseenNotes(sorted, "2026-11-01").map((n) => n.id)).toEqual(["b"]);
  });
  it("con una versión vieja, las posteriores; al día, ninguna", () => {
    expect(unseenNotes(sorted, "0.1.0").map((n) => n.id)).toEqual(["b", "d", "c"]);
    expect(unseenNotes(sorted, "0.2.1").map((n) => n.id)).toEqual(["b"]);
    expect(unseenNotes(sorted, "0.10.0")).toEqual([]);
  });
});

describe("groupByVersion", () => {
  it("junta las notas de cada versión, con la fecha de la más reciente", () => {
    const groups = groupByVersion(notesFor(notes, { owner: true, employee: true }));
    expect(groups.map((g) => [g.version, g.date, g.notes.map((n) => n.id)])).toEqual([
      ["0.10.0", "2026-11-28", ["b"]],
      ["0.2.1", "2026-11-16", ["d", "c"]],
      ["0.1.0", "2026-10-01", ["a"]],
    ]);
  });
});

// Guardia de AGENTS.md › Versiones y novedades: subir la versión sin nota, o anotar una versión futura, rompe los tests.
describe("versión de la app", () => {
  const real = readNotes();
  it("toda nota tiene una versión x.y.z", () => {
    for (const n of real) expect(n.version, n.id).toMatch(/^\d+\.\d+\.\d+$/);
  });
  it("package.json va en la versión de la nota más nueva", () => {
    const newest = real.map((n) => n.version).toSorted(compareVersions).at(-1);
    expect(appVersion()).toBe(newest);
  });
});
