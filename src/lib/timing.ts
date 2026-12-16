// Tiempos por petición: cuánto se va en la base, Auth, Storage y Redis, y en cuántas llamadas.
// Envuelve fetch una sola vez (todas esas llamadas son HTTP) y suma por tramo dentro de la petición en curso
// (AsyncLocalStorage). El middleware lo devuelve en Server-Timing y en una línea JSON por petición (p95/p99 en el log drain).
import { AsyncLocalStorage } from "node:async_hooks";

export type Span = { ms: number; n: number };
export type Timing = Record<string, Span>;

const store = new AsyncLocalStorage<Timing>();

/** Corre `fn` con su propio registro de tiempos. */
export const withTiming = <T>(fn: () => Promise<T>) => store.run({}, fn);
export const currentTiming = () => store.getStore();

function add(name: string, ms: number) {
  const t = store.getStore();
  if (!t) return;
  const span = (t[name] ??= { ms: 0, n: 0 });
  span.ms += ms;
  span.n++;
}

/** Mide un tramo secuencial de la petición (auth, sesión, render). */
export async function timed<T>(name: string, fn: () => Promise<T>): Promise<T> {
  const start = performance.now();
  try {
    return await fn();
  } finally {
    add(name, performance.now() - start);
  }
}

/** Tramo de una llamada HTTP según su destino. */
export function spanOf(url: string): string {
  const { host, pathname } = new URL(url);
  if (host.includes("upstash")) return "redis";
  if (pathname.startsWith("/rest/")) return "db";
  if (pathname.startsWith("/auth/")) return "auth-api";
  if (pathname.startsWith("/storage/")) return "storage";
  return "ext";
}

let installed = false;
/** Envuelve fetch global una vez. Fuera de una petición medida no hace nada distinto. */
export function instrumentFetch() {
  if (installed) return;
  installed = true;
  const original = globalThis.fetch;
  globalThis.fetch = async (input, init) => {
    if (!store.getStore()) return original(input, init);
    const url = typeof input === "string" ? input : input instanceof URL ? input.href : input.url;
    const start = performance.now();
    try {
      return await original(input, init);
    } finally {
      add(spanOf(url), performance.now() - start);
    }
  };
}

/**
 * Cabecera Server-Timing. Los tramos con varias llamadas suman sus duraciones aunque corran en paralelo:
 * `desc` dice cuántas fueron; el tiempo de pared es `total`.
 */
export function serverTiming(t: Timing, total: number): string {
  const parts = Object.entries(t).map(([name, s]) => `${name};dur=${s.ms.toFixed(1)}${s.n > 1 ? `;desc="${s.n} llamadas"` : ""}`);
  return [...parts, `total;dur=${total.toFixed(1)}`].join(", ");
}
