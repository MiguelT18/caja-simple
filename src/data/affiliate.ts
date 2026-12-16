// Programa de afiliados (docs/planes-de-suscripcion.md › Afiliados): lo que ve el afiliado en /app/cuenta/afiliado.
// Sin caché: son bonos y comisiones (dinero) y cambian con cada pago que se activa.
import type { Supabase } from "@/lib/supabase";
import { bonusStages, type BonusStage } from "./plans";
import { addDays, boliviaNow, periodStart, type Period } from "@/lib/dates";
import { fail } from "./mappers";

export interface Commission {
  id: string;
  /** Parte del bono del negocio, comisión % de un pago o la puesta en marcha de un Caja Fuerte. */
  kind: "bono" | "comision" | "puesta";
  /** Parte del bono (1 a 3; 0 es un bono completo de antes). */
  stage: number | null;
  /** El cobro que la creó (un pago puede dar varias filas); el id propio si el negocio se borró. */
  chargeId: string;
  businessId: string | null;
  businessName: string;
  chargeBs: number;
  /** Solo en las comisiones %. */
  rate: number | null;
  months: number | null;
  amountBs: number;
  createdAt: string;
  /** Día del pago del cliente en hora de Bolivia (AAAA-MM-DD). */
  date: string;
  payableAt: string;
  paidOutAt: string | null;
  /** Retenida (todavía no pasan los días desde el pago del cliente), por pagar o pagada. */
  status: "retenida" | "por pagar" | "pagada";
}

const total = (list: Commission[], status?: Commission["status"]) =>
  list.filter((c) => !status || c.status === status).reduce((sum, c) => sum + c.amountBs, 0);

/** Cada pago del cliente una sola vez: puede dar varias filas (partes del bono, comisión, puesta en marcha). */
const uniqueCharges = (list: Commission[]) => [...new Map(list.map((c) => [c.chargeId, c])).values()];

/** Siguiente período después de `start` (que ya es el inicio de uno). */
const nextPeriod = (start: string, period: Period) =>
  period === "dia" ? addDays(start, 1) : period === "semana" ? addDays(start, 7) : addDays(`${start.slice(0, 8)}28`, 7).slice(0, 8) + "01";

/**
 * Lo pagado por los referidos y la comisión por período, de `from` a `to`, con los períodos vacíos en cero para que el
 * gráfico muestre el tiempo seguido. Forma de WeekChart: `sales` = pagado, `expenses` = comisión.
 */
export function commissionsByPeriod(list: Commission[], from: string, to: string, period: Period) {
  const rows = new Map<string, { date: string; sales: number; expenses: number }>();
  for (let d = periodStart(from, period); d <= to; d = nextPeriod(d, period)) rows.set(d, { date: d, sales: 0, expenses: 0 });
  for (const c of list) {
    const r = rows.get(periodStart(c.date, period));
    if (!r) continue;
    r.expenses += c.amountBs;
  }
  for (const c of uniqueCharges(list)) {
    const r = rows.get(periodStart(c.date, period));
    if (r) r.sales += c.chargeBs;
  }
  return [...rows.values()];
}

export interface Referral {
  business_id: string;
  name: string;
  plan: string;
  plan_until: string | null;
  trial: boolean;
  months: number;
  founder: boolean;
  setup: boolean;
  closed: boolean;
}

/** Cómo va un negocio referido: lo ganado, el total del bono y la parte que sigue (null si no queda ninguna). */
export function referralStatus(
  r: Referral,
  list: Commission[],
  perks: { bonus: Record<"Negocio" | "Pro", { full: number; founder: number }>; stages: BonusStage[] },
) {
  const own = list.filter((c) => c.businessId === r.business_id);
  const bonus = perks.bonus[r.plan === "Pro" ? "Pro" : "Negocio"];
  const total = r.founder ? bonus.founder : bonus.full;
  const next = r.closed ? null : (bonusStages(total, perks.stages).find((s) => !own.some((c) => c.kind === "bono" && c.stage === s.stage)) ?? null);
  const sum = (kind: Commission["kind"]) => own.filter((c) => c.kind === kind).reduce((n, c) => n + c.amountBs, 0);
  // Lo ganado del bono; la puesta en marcha va aparte (no cuenta para el total).
  return { earned: sum("bono"), setupEarned: sum("puesta"), total, next };
}

/** Comisiones del afiliado, la más reciente primero, con los totales y cuántos llegaron con su link. RLS: solo las suyas. */
export async function affiliateSummary(sb: Supabase, range: { from: string; to: string }) {
  const [rows, referrals, pipeline] = await Promise.all([
    // shortcut: trae hasta 1000 comisiones y filtra el rango en JS; pasar el rango a la consulta si un afiliado llega a tantas.
    sb.from("referral_commissions").select("*").order("created_at", { ascending: false }).limit(1000),
    sb.rpc("affiliate_referrals"),
    sb.rpc("affiliate_pipeline"),
  ]);
  fail(rows.error);
  fail(referrals.error);
  fail(pipeline.error);
  const now = Date.now();
  const commissions = (rows.data ?? []).map(
    (c): Commission => ({
      id: c.id,
      kind: c.kind as Commission["kind"],
      stage: c.stage,
      chargeId: c.charge_id ?? c.id,
      businessId: c.business_id,
      businessName: c.business_name,
      chargeBs: c.charge_bs,
      rate: c.rate == null ? null : Number(c.rate),
      months: c.months,
      amountBs: c.amount_bs,
      createdAt: c.created_at,
      date: boliviaNow(new Date(c.created_at)).date,
      payableAt: c.payable_at,
      paidOutAt: c.paid_out_at,
      status: c.paid_out_at ? "pagada" : Date.parse(c.payable_at) <= now ? "por pagar" : "retenida",
    }),
  );
  const inRange = commissions.filter((c) => c.date >= range.from && c.date <= range.to);
  const r = referrals.data?.[0];
  return {
    commissions,
    inRange,
    totals: { held: total(commissions, "retenida"), payable: total(commissions, "por pagar"), paid: total(commissions, "pagada") },
    range: {
      charged: uniqueCharges(inRange).reduce((sum, c) => sum + c.chargeBs, 0),
      commission: total(inRange),
      payments: uniqueCharges(inRange).length,
      businesses: new Set(inRange.map((c) => c.businessName)).size,
      byStatus: (["retenida", "por pagar", "pagada"] as const).map((s) => ({ status: s, value: total(inRange, s) })),
    },
    pipeline: (pipeline.data ?? []) as Referral[],
    referrals: { people: r?.people ?? 0, businesses: r?.businesses ?? 0, paying: r?.paying ?? 0 },
  };
}
