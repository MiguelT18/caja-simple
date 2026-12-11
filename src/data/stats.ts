// Estadísticas del Resumen del negocio. Se agregan en la base (public.business_stats); aquí se arma el rango y se
// mapea. Nunca van a la caché: son ventas.
import type { Supabase } from "@/lib/supabase";
import { addDays, today } from "@/lib/dates";
import { fail } from "./mappers";

export type StatsPeriod = "30" | "60" | "90" | "anio" | "todo";

export interface BusinessStats {
  products: { id: string; name: string; qty: number; revenue: number }[];
  branches: { id: string; revenue: number; sales: number }[];
  hours: { hour: number; revenue: number }[];
  /** dow: 1 = lunes … 7 = domingo. days: días distintos con ventas, para comparar promedios. */
  weekdays: { dow: number; revenue: number; days: number }[];
  /** aId/bId: para armar el combo desde la idea (llegan desde la migración de combos). */
  pairs: { a: string; b: string; aId?: string; bId?: string; times: number }[];
  quiet: { id: string; name: string; stock: number; lastSale: string | null }[];
  /** Gastos del período por sucursal (sin los anulados). */
  expenses: { id: string; amount: number; count: number }[];
  /** Las 5 categorías que más gastan en cada sucursal (id = sucursal). */
  expenseCategories: { id: string; category: string; amount: number }[];
}

/** Períodos que se ofrecen según el plan: Gratis ve solo sus días de historial. */
export const statsPeriods = (historyDays: number | null): { value: StatsPeriod; label: string }[] =>
  historyDays === null
    ? [
        { value: "30", label: "30 días" },
        { value: "90", label: "90 días" },
        { value: "anio", label: "Este año" },
        { value: "todo", label: "Todo" },
      ]
    : [
        { value: "30", label: "30 días" },
        { value: "60", label: `${historyDays} días` },
      ];

/**
 * Rango del período que termina hoy y, si tiene sentido, el anterior del mismo largo (para la tendencia).
 * Un período que el plan no ofrece cae en 30 días. «Todo» y el período que toca el borde del historial no tienen anterior.
 */
export function statsRange(asked: string | null, today: string, historyDays: number | null) {
  const offered = statsPeriods(historyDays).map((p) => p.value);
  const period: StatsPeriod = offered.includes(asked as StatsPeriod) ? (asked as StatsPeriod) : "30";
  const days =
    period === "todo" ? null
    : period === "anio" ? Math.round((Date.parse(today) - Date.parse(`${today.slice(0, 4)}-01-01`)) / 86_400_000) + 1
    : period === "60" ? historyDays!
    : Number(period);
  const from = days === null ? "2000-01-01" : addDays(today, -(days - 1));
  const prev =
    days === null || (historyDays !== null && days * 2 > historyDays) ? undefined : { from: addDays(from, -days), to: addDays(from, -1), days };
  return { period, from, to: today, days, prev };
}

const num = (v: unknown) => Number(v ?? 0);

export function toStats(raw: unknown): BusinessStats {
  const r = (raw ?? {}) as Record<string, Record<string, unknown>[] | undefined>;
  return {
    products: (r.products ?? []).map((p) => ({ id: String(p.id), name: String(p.name), qty: num(p.qty), revenue: num(p.revenue) })),
    branches: (r.branches ?? []).map((b) => ({ id: String(b.id), revenue: num(b.revenue), sales: num(b.sales) })),
    hours: (r.hours ?? []).map((h) => ({ hour: num(h.hour), revenue: num(h.revenue) })),
    weekdays: (r.weekdays ?? []).map((w) => ({ dow: num(w.dow), revenue: num(w.revenue), days: num(w.days) })),
    pairs: (r.pairs ?? []).map((p) => ({ a: String(p.a), b: String(p.b), aId: p.aId ? String(p.aId) : undefined, bId: p.bId ? String(p.bId) : undefined, times: num(p.times) })),
    quiet: (r.quiet ?? []).map((q) => ({ id: String(q.id), name: String(q.name), stock: num(q.stock), lastSale: (q.last_sale as string | null) ?? null })),
    expenses: (r.expenses ?? []).map((e) => ({ id: String(e.id), amount: num(e.amount), count: num(e.count) })),
    expenseCategories: (r.expense_categories ?? []).map((e) => ({ id: String(e.id), category: String(e.category), amount: num(e.amount) })),
  };
}

/** El período y, si hay, el total vendido en el anterior. */
export async function businessStats(sb: Supabase, businessId: string, range: ReturnType<typeof statsRange>, userId: string) {
  // Un agregado tolera unos minutos: el período con hoy se guarda 60 s (el Resumen se recalcula con cada venta);
  // uno cerrado, un día. shortcut: «cerrado» = termina antes de ayer, por un turno abierto de ayer que aún anula ventas;
  // un turno abierto más días seguidos podría dejar cifras viejas hasta un día.
  // Import adentro: los tests de las funciones puras de este archivo no cargan astro:env (lo usa la caché).
  const { cached } = await import("@/lib/cache");
  const call = (from: string, to: string) =>
    cached(`st:${userId}:${businessId}:${from}:${to}`, to < addDays(today(), -1) ? 24 * 60 * 60 : 60, async () => {
      const { data, error } = await sb.rpc("business_stats", { p_business: businessId, p_from: from, p_to: to });
      fail(error);
      return data;
    }, () => []);
  const [now, before] = await Promise.all([call(range.from, range.to), range.prev ? call(range.prev.from, range.prev.to) : undefined]);
  const stats = toStats(now);
  const previous = before ? toStats(before).branches.reduce((n, b) => n + b.revenue, 0) : null;
  return { stats, previous };
}

/** Una idea escrita por la IA (la misma forma que guarda supabase/functions/ideas/lib.ts). */
/** Una idea de la IA, como la guarda la Edge Function `ideas` (supabase/functions/ideas/lib.ts › Idea). */
export interface AiIdea {
  title: string;
  text: string;
  type: "combo" | "promocion" | "inventario" | "catalogo" | "gastos" | "horario";
  branchId: string | null;
  /** Día de la semana, 1 = lunes … 7 = domingo. */
  day: number | null;
  productIds: string[];
  evidence: string[];
}

/**
 * Las ideas con IA de hoy (hora de Bolivia) para ese período, las más nuevas, y cuántas generaciones quedan.
 * Solo para la dueña con plan pago: ai_ideas_quota rechaza a los demás, y entonces no hay ideas ni botón.
 */
export async function aiIdeas(sb: Supabase, businessId: string, period: StatsPeriod, day: string) {
  const [latest, quota] = await Promise.all([
    sb
      .from("business_ai_ideas")
      .select("ideas, steps, created_at")
      .eq("business_id", businessId)
      .eq("period", period)
      .gte("created_at", `${day}T00:00:00-04:00`)
      .order("created_at", { ascending: false })
      .limit(1)
      .maybeSingle(),
    sb.rpc("ai_ideas_quota", { p_business: businessId }),
  ]);
  if (quota.error) return null;
  fail(latest.error);
  return {
    left: quota.data ?? 0,
    ideas: latest.data ? (latest.data.ideas as unknown as AiIdea[]) : null,
    /** Lo que consultó la IA, en palabras («Revisó qué se vende cada día»). */
    steps: latest.data ? (latest.data.steps as unknown as { label: string }[]).map((st) => st.label) : [],
    createdAt: latest.data?.created_at ?? null,
  };
}
