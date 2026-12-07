// Cuentas puras de los gastos fijos y los pendientes (ver supabase/migrations/*_fixed_expenses_payables.sql).
import { addDays, shortDate } from "./dates";

export type Frequency = "diario" | "semanal" | "quincenal" | "mensual";

export const frequencyLabel: Record<Frequency, string> = { diario: "Cada día", semanal: "Cada semana", quincenal: "Cada 15 días", mensual: "Cada mes" };

const STEP_DAYS: Record<Exclude<Frequency, "mensual">, number> = { diario: 1, semanal: 7, quincenal: 14 };

const daysBetween = (from: string, to: string) => Math.round((Date.parse(`${to}T12:00:00Z`) - Date.parse(`${from}T12:00:00Z`)) / 86_400_000);

/** El período `n` de un gasto fijo. Como en la base: siempre desde el primero, así el 31 cae el 30 o el 28 y vuelve al 31. */
export function occurrence(startsOn: string, frequency: Frequency, n: number) {
  if (frequency !== "mensual") return addDays(startsOn, n * STEP_DAYS[frequency]);
  const [y, m, d] = startsOn.split("-").map(Number);
  const month = m - 1 + n;
  const lastDay = new Date(Date.UTC(y, month + 1, 0)).getUTCDate();
  return new Date(Date.UTC(y, month, Math.min(d, lastDay), 12)).toISOString().slice(0, 10);
}

/** El próximo pago después de hoy (el de hoy ya es un pendiente). */
export function nextOccurrence(startsOn: string, frequency: Frequency, today: string) {
  if (startsOn > today) return startsOn;
  let n = Math.floor(daysBetween(startsOn, today) / (frequency === "mensual" ? 31 : STEP_DAYS[frequency]));
  while (occurrence(startsOn, frequency, n) <= today) n++;
  return occurrence(startsOn, frequency, n);
}

/** Cómo está el vencimiento, en texto (nunca solo con color). */
export function dueState(dueOn: string | null, today: string): { tone: "late" | "soon" | "later" | "none"; label: string } {
  if (!dueOn) return { tone: "none", label: "Sin vencimiento" };
  const days = daysBetween(today, dueOn);
  if (days < 0) return { tone: "late", label: days === -1 ? "Venció ayer" : `Venció hace ${-days} días` };
  if (days === 0) return { tone: "soon", label: "Vence hoy" };
  if (days === 1) return { tone: "soon", label: "Vence mañana" };
  return { tone: days <= 7 ? "soon" : "later", label: `Vence el ${shortDate(dueOn)}` };
}

/** Primero lo vencido, después lo que vence antes y al final lo que no tiene fecha (por el día que tocaba). */
export const payableOrder = (a: { dueOn: string | null; owedOn: string }, b: { dueOn: string | null; owedOn: string }) =>
  (a.dueOn ?? "9999-12-31").localeCompare(b.dueOn ?? "9999-12-31") || a.owedOn.localeCompare(b.owedOn);

/** Categorías de Por pagar que valen en todos los negocios (las mismas que private.default_expense_category). */
export const DEFAULT_PAYABLE_CATEGORIES = ["Alquiler", "Sueldos", "Servicios", "Proveedores", "Reembolsos", "Otros"];

/** Las de siempre más las aceptadas del negocio, sin repetir (sin importar mayúsculas), en orden alfabético. */
export function payableCategories(custom: string[]) {
  const byKey = new Map<string, string>();
  for (const name of [...DEFAULT_PAYABLE_CATEGORIES, ...custom]) if (!byKey.has(name.trim().toLowerCase())) byKey.set(name.trim().toLowerCase(), name.trim());
  return [...byKey.values()].sort((a, b) => a.localeCompare(b, "es"));
}

type FixedValues = Partial<Record<"concept" | "category" | "amount" | "frequency" | "starts_on" | "grace_days" | "payer" | "employee_id", unknown>> & { archived?: boolean };

/**
 * Qué cambia un cambio propuesto a un gasto fijo, en texto («Monto: Bs 500,00 → Bs 600,00»), para quien lo acepta.
 * `money` da formato a los montos y `person` el nombre de una ficha (el sueldo de quién).
 */
export function fixedChangeLines(before: FixedValues, after: FixedValues, money: (n: number) => string, person: (id: string) => string | undefined = () => undefined) {
  if (after.archived) return ["Se quita: deja de sumar pendientes nuevos. Lo que ya se debe sigue a la vista."];
  const show: Record<string, (v: unknown) => string> = {
    concept: (v) => `«${v}»`,
    category: (v) => String(v),
    amount: (v) => money(Number(v)),
    frequency: (v) => frequencyLabel[v as Frequency] ?? String(v),
    starts_on: (v) => String(v),
    grace_days: (v) => (v == null ? "sin vencimiento" : `${v} días`),
    payer: (v) => (v === "dueña" ? "quien es titular" : "la sucursal"),
    employee_id: (v) => (v ? (person(String(v)) ?? "una persona del equipo") : "nadie"),
  };
  const label: Record<string, string> = {
    concept: "Concepto",
    category: "Categoría",
    amount: "Monto",
    frequency: "Cada cuánto",
    starts_on: "Primer pago",
    grace_days: "Días para pagar",
    payer: "Lo paga",
    employee_id: "Sueldo de",
  };
  const same = (a: unknown, b: unknown) => (typeof a === "number" || typeof b === "number" ? Number(a) === Number(b) : (a ?? null) === (b ?? null));
  return Object.keys(label).flatMap((key) =>
    key in after && !same(before[key as keyof FixedValues], after[key as keyof FixedValues])
      ? [`${label[key]}: ${show[key](before[key as keyof FixedValues])} → ${show[key](after[key as keyof FixedValues])}`]
      : [],
  );
}
