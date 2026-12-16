// Cobro de planes (docs/planes-de-suscripcion.md): tipo de cambio del día, tasa de impuestos, datos de pago y los
// cobros de un negocio. Nada va a la caché: el tipo de cambio cambia cada día y un cobro es dinero.
import { TRIAL_DAYS, type BonusStage } from "./plans";
import type { Supabase } from "@/lib/supabase";
import { cached } from "@/lib/cache";
import { today } from "@/lib/dates";
import type { Quote } from "./plans";
import { fail } from "./mappers";
import type { PlanCharge } from "./types";

/** Tipo de cambio para el «hoy Bs …»: el de hoy o el último disponible. Sin tipo de cambio todavía, null. Sirve sin sesión. */
export async function currentQuote(sb: Supabase): Promise<Quote | null> {
  const [rate, settings] = await Promise.all([
    sb.from("exchange_rates").select("date, usd_bob").lte("date", today()).order("date", { ascending: false }).limit(1).maybeSingle(),
    sb.from("billing_settings").select("tax_rate").maybeSingle(),
  ]);
  if (!rate.data || !settings.data) return null;
  return { rate: Number(rate.data.usd_bob), rateDate: rate.data.date, tax: Number(settings.data.tax_rate) };
}

/** Promoción de fundadores vigente. */
export interface FounderPromo {
  slots: number;
  left: number;
  /** 0,5 = 50%. */
  discount: number;
  months: number;
  /** Con negocio: último día con precio fundador de ese negocio (si ya lo es). */
  until: string | null;
  /** Llegó con el enlace de un afiliado: tiene el precio fundador asegurado, con los cupos de referido. */
  referred: boolean;
}

/**
 * La promo de fundadores como la cuenta la base (founder_promo): los cupos reales, sin caché. null si está apagada,
 * o si ya no quedan cupos y este negocio no la tiene. Sirve sin sesión. Con `referred` (o un negocio referido), los
 * cupos son los de un referido (billing_settings.referral_founder_slots).
 */
export async function founderPromo(sb: Supabase, businessId?: string, referred = false): Promise<FounderPromo | null> {
  const load = async () => {
    const { data, error } = await sb.rpc("founder_promo", { ...(businessId && { p_business: businessId }), p_referred: referred });
    fail(error);
    return data;
  };
  // Sin negocio es la misma para todos (cupos y descuento): 5 minutos en Redis, porque la barra sale en casi cada página y
  // los cupos solo se mueven con un pago. Con negocio (página Plan) va fresca: trae su propio período de fundador.
  const data = businessId ? await load() : await cached(`promo:founder:${referred ? 1 : 0}`, 300, load, () => []);
  const row = data?.[0];
  if (!row) return null;
  const until = row.founder_until && row.founder_until >= today() ? row.founder_until : null;
  const left = Math.max(0, row.slots - row.taken);
  if (!until && (!row.active || left === 0)) return null;
  return { slots: row.slots, left, discount: Number(row.discount), months: row.months, until, referred: row.referred };
}

/** Programa de afiliados (billing_settings): lo que recibe el referido (meses gratis y prueba) y lo que gana el afiliado. */
export async function referralPerks(sb: Supabase) {
  const { data, error } = await sb.from("billing_settings").select("referral_free_months, referral_trial_days, referral_bonus_by_plan, referral_founder_factor, referral_bonus_stages, referral_hold_days, referral_payout_min_bs, referral_setup_bs").maybeSingle();
  fail(error);
  // Bono del afiliado por negocio que se queda, según el plan que paga (private.activate_plan_charge).
  const byPlan = (data?.referral_bonus_by_plan ?? {}) as Record<string, number>;
  const factor = Number(data?.referral_founder_factor ?? 0.72);
  const bonus = (plan: "Negocio" | "Pro", fallback: number) => {
    const full = Number(byPlan[plan] ?? fallback);
    return { full, founder: Math.round(full * factor) };
  };
  return {
    freeMonths: data?.referral_free_months ?? 1,
    trialDays: data?.referral_trial_days ?? TRIAL_DAYS,
    stages: (data?.referral_bonus_stages ?? []) as unknown as BonusStage[],
    holdDays: data?.referral_hold_days ?? 15,
    payoutMinBs: data?.referral_payout_min_bs ?? 40,
    setupBs: data?.referral_setup_bs ?? 80,
    /** Caja (Negocio) y Caja Fuerte (Pro): precio normal y precio fundador. */
    bonus: { Negocio: bonus("Negocio", 250), Pro: bonus("Pro", 450) },
  };
}

/** Cuándo recibió el negocio su mes gratis de referido; null si todavía no. */
export async function referralFreeMonthAt(sb: Supabase, businessId: string): Promise<string | null> {
  const { data, error } = await sb.from("businesses").select("referral_free_month_at").eq("id", businessId).maybeSingle();
  fail(error);
  return data?.referral_free_month_at ?? null;
}

/** Días de prueba del plan Caja que la dueña puede activar en este negocio (public.trial_offer); null si no le toca. */
export async function trialOffer(sb: Supabase, businessId: string): Promise<number | null> {
  const { data, error } = await sb.rpc("trial_offer", { p_business: businessId });
  fail(error);
  return data ?? null;
}

/** Quién invita con el código de /r/<código>: «Ana T.». null si el código no existe o el afiliado ya no está activo. Sirve sin sesión. */
export async function referralInvite(sb: Supabase, code: string): Promise<{ name: string } | null> {
  const { data, error } = await sb.rpc("referral_invite", { p_code: code });
  fail(error);
  return data?.[0] ?? null;
}

/** Si la cuenta de la sesión puede activar la invitación de `code`: «si», «ya» (ya tiene afiliado) o «no». */
export async function referralClaimable(sb: Supabase, code: string): Promise<"si" | "ya" | "no"> {
  const { data, error } = await sb.rpc("referral_claimable", { p_code: code });
  fail(error);
  return data === "si" || data === "ya" ? data : "no";
}

/** Negocios que la persona ve, para /planes (ahí el middleware no carga la sesión). Vencido cuenta como Gratis, como en la base. */
export async function ownedBusinesses(sb: Supabase, userId: string) {
  const { data, error } = await sb.from("businesses").select("slug, name, plan, plan_until, trial, owner_id").order("created_at");
  fail(error);
  const rows = data ?? [];
  const owned = rows
    .filter((b) => b.owner_id === userId)
    .map((b) => {
      const expired = b.plan_until !== null && b.plan_until < today();
      return { slug: b.slug, name: b.name, plan: expired ? ("Gratis" as const) : b.plan, planUntil: expired ? null : b.plan_until, trial: !expired && b.trial };
    });
  return { owned, worksElsewhere: rows.length > owned.length };
}

/** Datos para pagar (los carga un administrador con SQL en billing_settings). */
export async function paymentDetails(sb: Supabase) {
  const { data, error } = await sb.from("billing_settings").select("qr_image_url, bank_details, card_note").maybeSingle();
  fail(error);
  // Sin uno en la base, el QR del BCP de public/pagos (vence el 07/11/2028): el recorte para la página y el
  // póster liviano para descargar. Si la base tiene otro, sirve para las dos cosas.
  return {
    qrImageUrl: data?.qr_image_url ?? "/pagos/qr-codigo.webp",
    qrDownloadUrl: data?.qr_image_url ?? "/pagos/qr-descarga.jpg",
    bankDetails: data?.bank_details ?? null,
    cardNote: data?.card_note ?? null,
  };
}

/** Los cobros del negocio, el más reciente primero. RLS: solo la dueña los ve. */
export async function planCharges(sb: Supabase, businessId: string): Promise<PlanCharge[]> {
  const { data, error } = await sb.from("plan_charges").select("*").eq("business_id", businessId).order("created_at", { ascending: false }).limit(20);
  fail(error);
  const now = Date.now();
  return (data ?? []).map((c) => ({
    id: c.id,
    plan: c.plan as PlanCharge["plan"],
    period: c.period,
    extraBranches: c.extra_branches,
    usd: Number(c.usd),
    rate: Number(c.rate),
    rateDate: c.rate_date,
    taxRate: Number(c.tax_rate),
    amountBs: c.amount_bs,
    method: c.method,
    discount: Number(c.discount),
    discountMonths: c.discount_months,
    discountReason: c.discount_reason as PlanCharge["discountReason"],
    createdAt: c.created_at,
    expiresAt: c.expires_at,
    paidAt: c.paid_at,
    status: c.paid_at ? "pagado" : Date.parse(c.expires_at) > now ? "pendiente" : "vencido",
  }));
}
