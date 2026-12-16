// Fechas: el día del negocio se cuenta en hora de Bolivia (igual que private.today() en la base).
import { overnight } from "./format";

export const TIME_ZONE = "America/La_Paz";

/** El momento del día (color e ícono de un turno) sale de su hora de inicio: 5 a 12 mañana, 12 a 19 tarde, el resto noche. */
export function toneOf(start: string): "morning" | "afternoon" | "night" {
  const hour = Number(start.slice(0, 2));
  return hour >= 5 && hour < 12 ? "morning" : hour >= 12 && hour < 19 ? "afternoon" : "night";
}

const dayFormat = new Intl.DateTimeFormat("en-CA", { timeZone: TIME_ZONE });
const clockFormat = new Intl.DateTimeFormat("es-BO", { timeZone: TIME_ZONE, hour: "2-digit", minute: "2-digit", hourCycle: "h23" });
const stampFormat = new Intl.DateTimeFormat("es-BO", {
  timeZone: TIME_ZONE,
  day: "numeric",
  month: "short",
  hour: "2-digit",
  minute: "2-digit",
  hourCycle: "h23",
});
const partsFormat = new Intl.DateTimeFormat("en-CA", {
  timeZone: TIME_ZONE,
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
  hour: "2-digit",
  minute: "2-digit",
  hourCycle: "h23",
});

const longFormat = new Intl.DateTimeFormat("es-BO", { timeZone: "UTC", weekday: "long", day: "numeric", month: "long" });

/** «Martes 3 de noviembre» para un día AAAA-MM-DD (el día ya está en hora de Bolivia). */
export const longDate = (date: string) => {
  const text = longFormat.format(new Date(`${date}T12:00:00Z`)).replace(",", "");
  return text[0].toUpperCase() + text.slice(1);
};

const shortFormat = new Intl.DateTimeFormat("es-BO", { timeZone: "UTC", day: "numeric", month: "short" });

/** «3 nov» para un día AAAA-MM-DD. */
export const shortDate = (date: string) => shortFormat.format(new Date(`${date}T12:00:00Z`)).replace(".", "");

/** Hoy (AAAA-MM-DD) en Bolivia. */
export const today = () => dayFormat.format(new Date());

/** El día (AAAA-MM-DD) en Bolivia de un instante. */
export const dayOf = (iso: string) => dayFormat.format(new Date(iso));

/** «14:05». */
export const clock = (iso: string) => clockFormat.format(new Date(iso));

/** «31 oct, 14:05». */
export const stamp = (iso: string) => stampFormat.format(new Date(iso));

export const addDays = (date: string, days: number) => {
  const d = new Date(`${date}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
};

/** Los 7 días que terminan en `end`, del más antiguo al más reciente. */
export const lastWeek = (end: string) => Array.from({ length: 7 }, (_, i) => addDays(end, i - 6));

const isDay = (v: string | null): v is string => !!v && /^\d{4}-\d{2}-\d{2}$/.test(v) && !Number.isNaN(Date.parse(v)) && addDays(v, 0) === v;
const daysBetween = (from: string, to: string) => Math.round((Date.parse(to) - Date.parse(from)) / 86_400_000);

/**
 * Rango de días de `?desde=&hasta=` (AAAA-MM-DD). Sin ellos, o si no son fechas, los últimos 7 días hasta `end`.
 * Si vienen al revés se dan vuelta; si pasa de `maxDays`, se recorta desde `hasta`.
 */
export function parseRange(params: URLSearchParams, end = today(), maxDays = 92) {
  let from = params.get("desde");
  let to = params.get("hasta");
  if (!isDay(to)) to = end;
  if (!isDay(from)) from = addDays(to, -6);
  if (from > to) [from, to] = [to, from];
  if (daysBetween(from, to) >= maxDays) from = addDays(to, -(maxDays - 1));
  // Con hora (?desdeHora=&hastaHora=, HH:MM): el rango empieza y termina a esa hora; si falta una, el día entero.
  const time = params.has("desdeHora") || params.has("hastaHora");
  const fromTime = time ? (isClock(params.get("desdeHora")) ?? "00:00") : undefined;
  const toTime = time ? (isClock(params.get("hastaHora")) ?? "23:59") : undefined;
  return { from, to, days: daysBetween(from, to) + 1, fromTime, toTime };
}

const isClock = (v: string | null) => (v && /^([01]\d|2[0-3]):[0-5]\d$/.test(v) ? v : undefined);

/** ¿Cae el momento (día AAAA-MM-DD y hora HH:MM de Bolivia) dentro del rango? Sin hora en el rango, alcanza con el día. */
export function inRange(range: { from: string; to: string; fromTime?: string; toTime?: string }, date: string, time: string) {
  const at = `${date} ${time}`;
  return at >= `${range.from} ${range.fromTime ?? "00:00"}` && at <= `${range.to} ${range.toTime ?? "23:59"}`;
}

/** Fecha (AAAA-MM-DD) y minuto del día en hora de Bolivia, igual que el día del negocio. */
export function boliviaNow(at = new Date()) {
  const p = Object.fromEntries(partsFormat.formatToParts(at).map((x) => [x.type, x.value]));
  return { date: `${p.year}-${p.month}-${p.day}`, minutes: Number(p.hour) * 60 + Number(p.minute) };
}

const minutesOf = (hhmm: string) => Number(hhmm.slice(0, 2)) * 60 + Number(hhmm.slice(3, 5));

/** Margen para abrir un turno: minutos antes del inicio y después del cierre (los de cada empleado; igual que private.in_shift_window). */
export type OpenMargins = { early: number; late: number };
export const DEFAULT_MARGINS: OpenMargins = { early: 30, late: 30 };

const hhmm = (m: number) => {
  const x = ((m % 1440) + 1440) % 1440;
  return `${String(Math.floor(x / 60)).padStart(2, "0")}:${String(x % 60).padStart(2, "0")}`;
};

/** ¿Se puede abrir el turno ahora? De `early` min antes del inicio a `late` min después del cierre, cruzando la medianoche. */
export function inShiftWindow(s: { start: string; end: string }, margins = DEFAULT_MARGINS, now = boliviaNow()) {
  const from = minutesOf(s.start) - margins.early;
  const span = Math.min(((minutesOf(s.end) - minutesOf(s.start) + 1440) % 1440) + margins.early + margins.late, 1440);
  return (now.minutes - from + 2880) % 1440 < span;
}

/** Minutos que faltan para poder abrir el turno (0 si ya se puede): para elegir el próximo. */
export const minutesUntilOpen = (s: { start: string }, margins = DEFAULT_MARGINS, now = boliviaNow()) =>
  (minutesOf(s.start) - margins.early - now.minutes + 2880) % 1440;

/** Hora (HH:MM) desde la que se puede abrir el turno. */
export const openFrom = (s: { start: string }, margins = DEFAULT_MARGINS) => hhmm(minutesOf(s.start) - margins.early);

/** Hora (HH:MM) hasta la que se puede abrir el turno. */
export const openUntil = (s: { end: string }, margins = DEFAULT_MARGINS) => hhmm(minutesOf(s.end) + margins.late);

/**
 * Cuánto va del horario de un turno abierto el día `openedOn` (cruza la medianoche si termina antes de empezar).
 * `elapsed` se queda entre 0 y `total`; `late` dice si ya pasó la hora de cierre.
 */
export function shiftProgress(s: { start: string; end: string }, openedOn: string, now = boliviaNow()) {
  const start = minutesOf(s.start);
  const total = minutesOf(s.end) - start + (overnight(s) ? 1440 : 0);
  const days = Math.round((Date.parse(now.date) - Date.parse(openedOn)) / 86_400_000);
  const raw = days * 1440 + now.minutes - start;
  return { elapsed: Math.min(Math.max(raw, 0), total), total, late: raw > total };
}

export type Period = "dia" | "semana" | "mes";

/** Primer día del período que contiene `date`: el mismo día, el lunes de su semana o el 1 de su mes. */
export function periodStart(date: string, period: Period) {
  if (period === "mes") return `${date.slice(0, 8)}01`;
  if (period === "dia") return date;
  const weekday = new Date(`${date}T12:00:00Z`).getUTCDay(); // 0 = domingo
  return addDays(date, -((weekday + 6) % 7));
}

/**
 * Una hora escrita a mano, como en TimeInput: «8», «830», «8:30», «8.30» o «20h» → «08:00», «08:30»… También en 12 horas:
 * «8 pm», «8:30 p. m.», «12 a.m.» → «20:00», «20:30», «00:00». null si no es una hora del día (0:00 a 23:59).
 */
export function parseTime(text: string): string | null {
  let t = text.trim().toLowerCase().replace(/\s*h(rs?)?$/, "");
  const half = /\s*([ap])\.?\s*(?:m\.?)?$/.exec(t);
  if (half) t = t.slice(0, half.index);
  const m = /^(\d{1,2})(?:[:.,]?(\d{2}))?$/.exec(t) ?? /^(\d{1,2})[:.,](\d)$/.exec(t);
  if (!m) return null;
  let h = Number(m[1]);
  const min = m[2] === undefined ? 0 : m[2].length === 1 ? Number(m[2]) * 10 : Number(m[2]);
  if (half) {
    if (h < 1 || h > 12) return null;
    h = (h % 12) + (half[1] === "p" ? 12 : 0);
  }
  if (h > 23 || min > 59) return null;
  return `${String(h).padStart(2, "0")}:${String(min).padStart(2, "0")}`;
}

/**
 * El nombre de un turno sale de su hora de inicio (no se escribe): Madrugada (00:00–04:59), Mañana (05:00–11:59), Tarde
 * (12:00–18:59) o Noche (19:00–23:59). Es la misma regla que private.shift_period en la base.
 */
export function shiftPeriod(start: string): "Madrugada" | "Mañana" | "Tarde" | "Noche" {
  const hour = Number(start.slice(0, 2));
  return hour < 5 ? "Madrugada" : hour < 12 ? "Mañana" : hour < 19 ? "Tarde" : "Noche";
}

/**
 * Los nombres de los turnos de una sucursal, en el mismo orden que sus horas de inicio («HH:MM»). Si dos caen en la
 * misma franja llevan la hora: «Mañana 07:00» y «Mañana 10:00». Igual que private.name_shifts en la base.
 */
export function shiftNames(starts: string[]): string[] {
  const count = new Map<string, number>();
  for (const s of starts) count.set(shiftPeriod(s), (count.get(shiftPeriod(s)) ?? 0) + 1);
  return starts.map((s) => (count.get(shiftPeriod(s))! > 1 ? `${shiftPeriod(s)} ${s}` : shiftPeriod(s)));
}

/** Cómo se ven las horas en los campos de hora: «14:00» o «2:00 p. m.». Lo que se guarda es siempre «HH:MM». */
export type TimeFormat = "24" | "12";

/** «14:30» → «2:30 p. m.» en 12 horas; en 24 horas queda igual. */
export function formatTime(time: string, format: TimeFormat): string {
  if (format === "24") return time;
  const h = Number(time.slice(0, 2));
  return `${h % 12 || 12}:${time.slice(3, 5)} ${h < 12 ? "a. m." : "p. m."}`;
}
