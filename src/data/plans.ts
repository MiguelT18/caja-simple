// Planes y precios (docs/planes-de-suscripcion.md). El precio está en dólares sin impuestos; en bolivianos se calcula
// al mostrarlo y al cobrar, con el tipo de cambio del BCB del día. Nunca se guarda un precio fijo en Bs.
import { PUBLIC_UPGRADE_URL } from "astro:env/client";
import { addDays, longDate } from "@/lib/dates";
import { occurrence } from "@/lib/payables";

// Id interno (enum public.plan) → nombre que se ve. Sucursales ya no se vende: queda por el historial de cobros.
export type PlanName = "Gratis" | "Negocio" | "Pro";

/** Sucursales (ya no se vende) cuenta como Caja: sus negocios pasaron ahí con sus sucursales. */
export const asPlan = (plan: PlanName | "Sucursales"): PlanName => (plan === "Sucursales" ? "Negocio" : plan);

/** El nombre del plan en la interfaz: nunca escribas «Gratis» o «Negocio» a mano. */
export const planLabel: Record<PlanName | "Sucursales", string> = { Gratis: "Libreta", Negocio: "Caja", Pro: "Caja Fuerte", Sucursales: "Sucursales" };

export interface PlanLimits {
  branches: number | null;
  historyDays: number | null;
  reports: boolean;
  /** Productos en el catálogo. */
  products: number | null;
  /** Control de stock: cambiarlo a mano y que las ventas lo descuenten. Sin él, el que había queda a la vista, congelado. */
  stock: boolean;
  /** Importar o pegar productos de una planilla, y armar combos. */
  bulk: boolean;
  /** Crear y aplicar promociones con descuento. */
  promotions: boolean;
  /** Personas en el equipo (la dueña no cuenta). */
  employees: number | null;
  /** Meseros (equipo que atiende mesas y no maneja dinero), aparte de `employees`. */
  waiters: number | null;
  /** Ideas con IA en el Resumen. */
  ai: boolean;
}

// Lo que la app aplica de cada plan; null = sin tope. La base es la que manda (migraciones plan_limits y
// free_plan_limits, promotions, planes_libreta_caja_fuerte; bulk de importar, en la Action importProducts): esto solo lo
// muestra y tiene que coincidir. Las sucursales de más se cobran como extras en los planes pagos.
export const planLimits: Record<PlanName, PlanLimits> = {
  Gratis: { branches: 1, historyDays: 90, reports: false, products: 150, stock: true, bulk: false, promotions: false, employees: 0, waiters: 0, ai: false },
  Negocio: { branches: null, historyDays: null, reports: true, products: null, stock: true, bulk: true, promotions: true, employees: 3, waiters: 5, ai: false },
  Pro: { branches: null, historyDays: null, reports: true, products: null, stock: true, bulk: true, promotions: true, employees: null, waiters: null, ai: true },
};

/** Días que dura la prueba del plan Caja: una vez por persona, la activa la dueña en la página Plan (public.start_trial). */
export const TRIAL_DAYS = 30;

/** Días que quedan hasta `until` incluido (AAAA-MM-DD): el último día es 1. */
export const daysLeft = (until: string, today: string) => Math.round((Date.parse(until) - Date.parse(today)) / 86_400_000) + 1;

/** «prueba gratis, quedan 12 días» o «pagado hasta el 8 de diciembre de 2026»; sin vencimiento, null. */
export function untilLabel({ planUntil, trial }: { planUntil?: string | null; trial?: boolean }, today: string) {
  if (!planUntil) return null;
  if (!trial) return `pagado hasta el ${longDate(planUntil).replace(/^\S+ /, "")}`;
  const n = daysLeft(planUntil, today);
  return `prueba gratis, ${n <= 1 ? "último día" : `quedan ${n} días`}`;
}

/**
 * Hasta cuándo queda el plan si se paga un cobro, como `private.activate_plan_charge`: el mismo plan todavía vigente
 * (también en la prueba) se renueva desde el día siguiente al vencimiento; otro plan empieza hoy. `freeMonths`: los meses
 * gratis del primer pago de un referido, que la base suma al final.
 */
export function paidUntil(business: { plan: PlanName; planUntil?: string | null }, plan: PlanName, period: Period, today: string, freeMonths = 0) {
  const renews = business.plan === plan && !!business.planUntil && business.planUntil >= today;
  const start = renews ? addDays(business.planUntil!, 1) : today;
  const until = addDays(occurrence(start, "mensual", period === "mensual" ? 1 : 12), -1);
  return { renews, until: freeMonths > 0 ? occurrence(until, "mensual", freeMonths) : until };
}

/** El plan que vale hoy (igual que private.effective_plan): uno pago con `until` ya pasado cuenta como Gratis. */
export const effectivePlan = (plan: PlanName, until: string | null | undefined, today: string): PlanName =>
  until && until < today ? "Gratis" : plan;

// WhatsApp donde llegan los comprobantes de pago (+591 67677457). PUBLIC_UPGRADE_URL lo reemplaza si está definida.
export const upgradeUrl: string = PUBLIC_UPGRADE_URL || "https://wa.me/59167677457";

export interface Plan {
  name: PlanName;
  audience: string;
  features: PlanFeature[];
  /** «Más elegido». */
  featured?: boolean;
}

export type Period = "mensual" | "anual";

// US$ (sin impuestos, si algún día los hay). El cobro lo calcula la base (private.plan_usd): esto solo lo muestra y tiene que coincidir
// (plans.test.ts). El anual trae 2 meses gratis.
export const planUsd = {
  Negocio: { mensual: 15, anual: 150 },
  Pro: { mensual: 29, anual: 290 },
  /** Cada sucursal además de la primera, en cualquier plan pago. */
  extraBranch: { mensual: 9, anual: 90 },
} as const;

/** US$ sin impuestos de un plan con `extra` sucursales más allá de la primera. */
export const usdFor = (plan: PlanName, period: Period, extra = 0) =>
  plan === "Gratis" ? 0 : planUsd[plan][period] + extra * planUsd.extraBranch[period];

/**
 * Total en bolivianos, redondeado al boliviano (igual que private.bs_total). Sin NIT la tasa es 0 y el total es
 * US$ × TC. Con impuestos, van sobre el total facturado: por eso se divide entre (1 − tasa).
 */
export const bsTotal = (usd: number, rate: number, tax: number) => Math.round((usd * rate) / (1 - tax) + 1e-9);

/**
 * US$ con descuento (precio fundador), redondeado a centavos como la base. En el anual, el descuento cubre solo
 * `months` de los 12 meses (los de fundador que le quedan): round(usd × (1 − d × months / 12), 2).
 */
export const discounted = (usd: number, discount: number, months = 12) =>
  Math.round(usd * (1 - (discount * months) / 12) * 100 + 1e-9) / 100;

/**
 * Meses de precio fundador que le quedan a un negocio cuyo período termina `until` (su último día, AAAA-MM-DD),
 * contando enteros los empezados y hasta 12. Igual que private.create_plan_charge.
 */
export function founderMonthsLeft(until: string, today: string) {
  const [ty, tm, td] = today.split("-").map(Number);
  const end = new Date(`${until}T00:00:00Z`);
  end.setUTCDate(end.getUTCDate() + 1);
  const [ey, em, ed] = [end.getUTCFullYear(), end.getUTCMonth() + 1, end.getUTCDate()];
  if (`${ey}-${String(em).padStart(2, "0")}-${String(ed).padStart(2, "0")}` <= today) return 0;
  const months = (ey - ty) * 12 + (em - tm) - (ed < td ? 1 : 0);
  // Los días que sobran después de los meses enteros cuentan como un mes más.
  return Math.min(12, months + (ed !== td ? 1 : 0));
}

export interface BonusStage {
  stage: number;
  /** Meses pagados del negocio con los que se gana. */
  months: number;
  share: number;
}

/** Bono del afiliado en partes (Bs), como private.activate_plan_charge: la última es el total menos las anteriores. */
export function bonusStages(total: number, stages: BonusStage[]) {
  const amounts = stages.slice(0, -1).map((s) => Math.round(total * s.share));
  amounts.push(total - amounts.reduce((sum, n) => sum + n, 0));
  return stages.map((s, i) => ({ stage: s.stage, months: s.months, amount: amounts[i] }));
}

/**
 * Lo que recibe quien llega con el enlace de un afiliado, para el texto que comparte y sus condiciones: el precio
 * fundador mientras dure el programa, si no, los meses gratis; siempre el alta asistida. La prueba solo se anuncia si es
 * más larga que la de cualquiera.
 */
export function referralOffer(founder: { discount: number; months: number } | null, perks: { freeMonths: number; trialDays: number }) {
  const trial = perks.trialDays > TRIAL_DAYS ? [`${perks.trialDays} días de prueba`] : [];
  const span = founder?.months === 12 ? "el primer año" : `los primeros ${founder?.months} meses`;
  const free = perks.freeMonths === 1 ? "un mes gratis" : `${perks.freeMonths} meses gratis`;
  const first = founder
    ? [`precio fundador (${Math.round(founder.discount * 100)}% de descuento ${span})`, ...trial]
    : [...trial, ...(perks.freeMonths > 0 ? [`${free} en tu segundo pago`] : [])];
  return first.length ? `${first.join(", ")} y la app configurada` : "la app configurada";
}

const usdFormat = (n: number) => n.toLocaleString("es-BO", { minimumFractionDigits: Number.isInteger(n) ? 0 : 2, maximumFractionDigits: 2 });
/** «US$ 15», «US$ 5,50». */
export const usdLabel = (n: number) => `US$ ${usdFormat(n)}`;

/** Tipo de cambio y tasa con que se calcula el «hoy Bs …». */
export interface Quote {
  rate: number;
  /** Día del tipo de cambio (AAAA-MM-DD): el de hoy o, si no se pudo obtener, el último. */
  rateDate: string;
  tax: number;
}

/**
 * Precio de un plan (con 1 local) como lo muestra la app: «US$ 15 al mes · hoy Bs 177» (con impuestos, «+ impuestos
 * al mes»). Sin tipo de cambio, solo dólares. La sucursal extra va aparte (`extraPrice`).
 */
export function priceOf(plan: PlanName, period: Period, quote?: Quote | null) {
  if (plan === "Gratis") return { usd: "US$ 0", detail: "Sin vencimiento", today: null };
  return usdPrice(planUsd[plan][period], period, quote);
}

/** Precio de cada sucursal extra: «US$ 9 al mes · hoy Bs 106». */
export const extraPrice = (period: Period, quote?: Quote | null) => usdPrice(planUsd.extraBranch[period], period, quote);

function usdPrice(usd: number, period: Period, quote?: Quote | null) {
  const per = period === "mensual" ? "al mes" : "al año";
  // Sin NIT (tasa 0) no se habla de impuestos: el precio es el final.
  const tax = quote?.tax ? "+ impuestos " : "";
  const today = quote ? `hoy Bs ${bsTotal(usd, quote.rate, quote.tax).toLocaleString("es-BO")}` : null;
  return { usd: usdLabel(usd), detail: `${tax}${per}`, today };
}

/** Lo que todavía no está hecho va con «Próximamente»: el plan no promete lo que la app no hace. */
export type PlanFeature = string | { text: string; soon: true };
const soon = (text: string): PlanFeature => ({ text, soon: true });

export const plans: Plan[] = [
  {
    name: "Gratis",
    audience: "Para quien atiende solo su negocio. Gratis, sin vencimiento.",
    features: [
      "Solo tú: abres la caja, vendes y cierras el día",
      "1 local por negocio, negocios ilimitados",
      "Ventas, gastos y cuadre de caja",
      "Cobros en efectivo, QR o transferencia",
      "Hasta 150 productos, con su stock",
      "Vende aunque se corte el internet",
      "Datos para facturar en el Portal del SIN",
      "Historial de los últimos 90 días",
    ],
  },
  {
    name: "Negocio",
    audience: "Cuando ya tienes empleados: turnos, cuadre por persona y la caja en vivo desde tu celular.",
    featured: true,
    features: [
      "Todo lo de Libreta",
      "Hasta 3 personas en tu equipo",
      "Turnos y cuadre por persona",
      "La caja en vivo desde tu celular",
      "Productos sin límite: importa desde Excel y arma combos",
      "Promociones: descuentos, 2x1 o precios por fecha o día",
      "Reportes por día, semana y mes; exporta a Excel o PDF",
      "Historial completo, sin límite de días",
    ],
  },
  {
    name: "Pro",
    audience: "Para crecer: tu asistente responde por WhatsApp e ideas con IA para vender más. Te dejamos todo configurado.",
    features: [
      "Todo lo de Caja",
      "Equipo sin límite",
      "Ideas con IA para vender más (3 por día)",
      "Te dejamos la app configurada",
      "Soporte prioritario",
      soon("Asistente de WhatsApp: 300 conversaciones al mes"),
    ],
  },
];
