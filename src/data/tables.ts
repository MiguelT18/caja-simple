// Mesas y cocina de un restaurante (docs/modelo-de-datos.md › Mesas y cocina). Nunca va a la caché.
import { bestDiscount, type Promo } from "@/lib/promos";
import type { Supabase } from "@/lib/supabase";
import { fail } from "./mappers";

export interface DiningTable {
  id: string;
  name: string;
  /** Fuera de servicio: no sale en el mapa. */
  active: boolean;
}

export interface Station {
  id: string;
  name: string;
}

/** Un plato del menú y la estación que lo prepara (null: nadie, lo sirve quien atiende). */
export interface Dish {
  id: string;
  name: string;
  category: string;
  stationId: string | null;
}

/** Lo que se configura en «Mesas y cocina» de una sucursal. */
export async function salonSetup(sb: Supabase, businessId: string, branchId: string) {
  const [tables, stations, products, branch, business, devices] = await Promise.all([
    sb.from("dining_tables").select("id, name, active").eq("branch_id", branchId).order("sort").order("created_at"),
    sb.from("stations").select("id, name").eq("business_id", businessId).order("sort").order("created_at"),
    sb.from("products").select("id, name, station_id, categories(name), components:product_components!product_components_combo_id_business_id_fkey(component_id)").eq("business_id", businessId).order("name"),
    sb.from("branches").select("kitchen_alert_min").eq("id", branchId).single(),
    sb.from("businesses").select("pay_qr_path").eq("id", businessId).single(),
    // Vinculadas: ya usaron su código (pair_expires_at queda vacío) y no se quitaron.
    sb.from("station_devices").select("id, station_id, last_seen_at").eq("branch_id", branchId).is("revoked_at", null).is("pair_expires_at", null).order("created_at"),
  ]);
  for (const r of [tables, stations, products, branch, business, devices]) fail(r.error);
  const payQrPath = business.data!.pay_qr_path;
  const signed = payQrPath ? await sb.storage.from("branch-images").createSignedUrl(payQrPath, 3600) : undefined;
  return {
    tables: (tables.data ?? []) as DiningTable[],
    stations: (stations.data ?? []) as Station[],
    screens: (devices.data ?? []).map((d) => ({ id: d.id, stationId: d.station_id, seenAt: d.last_seen_at })),
    // Un combo se reparte solo entre las estaciones de sus productos: no se le asigna una.
    dishes: (products.data ?? [])
      .filter((p) => !p.components?.length)
      .map((p): Dish => ({ id: p.id, name: p.name, category: p.categories?.name ?? "Sin categoría", stationId: p.station_id })),
    combos: (products.data ?? []).filter((p) => p.components?.length).length,
    alertMin: branch.data!.kitchen_alert_min,
    payQr: signed?.data?.signedUrl,
  };
}

// Cuentas abiertas ----------------------------------------------------------------------------------------------

export type ItemState = "pendiente" | "preparando" | "listo" | "entregado" | "anulado";

/** En qué va un plato pedido. Sin tareas (nadie lo prepara), queda entregado al enviar. */
export function itemState(item: { voidedAt: string | null; deliveredAt: string | null; tasks: string[] }): ItemState {
  if (item.voidedAt) return "anulado";
  if (item.deliveredAt) return "entregado";
  if (item.tasks.length && item.tasks.every((t) => t === "listo")) return "listo";
  return item.tasks.some((t) => t !== "pendiente") ? "preparando" : "pendiente";
}

export interface TabItem {
  id: string;
  productId: string | null;
  name: string;
  qty: number;
  price: number;
  note: string | null;
  state: ItemState;
  sentAt: string;
  voidRequested: boolean;
  voidReason: string | null;
}

export interface Tab {
  id: string;
  label: string;
  status: "abierta" | "por_cobrar" | "cobrada" | "anulada";
  tableId: string | null;
  /** Mesas sumadas a la cuenta, además de la principal. */
  extraTables: string[];
  waiterId: string | null;
  openedAt: string;
  claimsPaid: boolean;
  items: TabItem[];
  total: number;
  /** Platos listos sin entregar. */
  ready: number;
}

const TAB_COLUMNS =
  "id, label, status, table_id, waiter_id, created_at, claims_paid_at, order_tables(table_id), order_items(id, product_id, name, qty, unit_price, note, delivered_at, voided_at, void_requested_at, void_reason, order_tickets(sent_at), order_tasks(status))";

// El tipo generado no sigue las relaciones de más de un nivel: se describe lo que trae TAB_COLUMNS.
interface TabRow {
  id: string;
  label: string;
  status: Tab["status"];
  table_id: string | null;
  waiter_id: string | null;
  created_at: string;
  claims_paid_at: string | null;
  order_tables: { table_id: string }[];
  order_items: {
    id: string;
    product_id: string | null;
    name: string;
    qty: number;
    unit_price: number;
    note: string | null;
    delivered_at: string | null;
    voided_at: string | null;
    void_requested_at: string | null;
    void_reason: string | null;
    order_tickets: { sent_at: string } | null;
    order_tasks: { status: string }[];
  }[];
}

export function toTab(o: TabRow): Tab {
  const items = o.order_items
    .map((i): TabItem => ({
      id: i.id,
      productId: i.product_id,
      name: i.name,
      qty: i.qty,
      price: Number(i.unit_price),
      note: i.note,
      state: itemState({ voidedAt: i.voided_at, deliveredAt: i.delivered_at, tasks: i.order_tasks.map((t) => t.status) }),
      sentAt: i.order_tickets?.sent_at ?? o.created_at,
      voidRequested: !!i.void_requested_at && !i.voided_at,
      voidReason: i.void_reason,
    }))
    .sort((a, b) => a.sentAt.localeCompare(b.sentAt) || a.name.localeCompare(b.name, "es"));
  const live = items.filter((i) => i.state !== "anulado");
  return {
    id: o.id,
    label: o.label,
    status: o.status,
    tableId: o.table_id,
    extraTables: o.order_tables.map((t) => t.table_id),
    waiterId: o.waiter_id,
    openedAt: o.created_at,
    claimsPaid: !!o.claims_paid_at,
    items,
    total: Math.round(live.reduce((s, i) => s + i.qty * i.price, 0) * 100) / 100,
    ready: live.filter((i) => i.state === "listo").reduce((s, i) => s + i.qty, 0),
  };
}

/**
 * Lo que descuentan hoy las promociones en la cuenta: la base cobra así (una línea por plato y precio), y la
 * precuenta y el vuelto tienen que decir lo mismo.
 */
export function tabDiscount(items: TabItem[], promos: Record<string, Promo[]>) {
  const lines = new Map<string, { productId: string; qty: number; price: number }>();
  for (const i of items) {
    if (i.state === "anulado" || !i.productId) continue;
    const key = `${i.productId}:${i.price}`;
    const line = lines.get(key) ?? { productId: i.productId, qty: 0, price: i.price };
    lines.set(key, { ...line, qty: line.qty + i.qty });
  }
  const total = [...lines.values()].reduce((s, l) => s + (bestDiscount(promos[l.productId] ?? [], l.qty, l.price)?.discount ?? 0), 0);
  return Math.round(total * 100) / 100;
}

/** El QR de cobro del negocio (enlace firmado), o undefined si no lo subió. */
export async function payQrUrl(sb: Supabase, businessId: string) {
  const { data, error } = await sb.from("businesses").select("pay_qr_path").eq("id", businessId).single();
  fail(error);
  if (!data!.pay_qr_path) return undefined;
  const signed = await sb.storage.from("branch-images").createSignedUrl(data!.pay_qr_path, 3600);
  return signed.data?.signedUrl;
}

export interface FloorTable {
  id: string;
  name: string;
  call: "mesero" | "cuenta" | null;
  /** La cuenta que ocupa la mesa (como principal o sumada). */
  tab?: Tab;
}

/** El mapa de una sucursal: sus mesas en servicio y las cuentas abiertas. Nunca va a la caché. */
export async function floor(sb: Supabase, branchId: string) {
  const [tables, orders] = await Promise.all([
    sb.from("dining_tables").select("id, name, call_kind, called_at").eq("branch_id", branchId).eq("active", true).order("sort").order("created_at"),
    sb.from("orders").select(TAB_COLUMNS).eq("branch_id", branchId).eq("kind", "cuenta").in("status", ["abierta", "por_cobrar"]).order("created_at"),
  ]);
  fail(tables.error);
  fail(orders.error);
  const tabs = ((orders.data ?? []) as unknown as TabRow[]).map(toTab);
  return {
    tables: (tables.data ?? []).map((t): FloorTable => ({
      id: t.id,
      name: t.name,
      call: t.called_at ? (t.call_kind as FloorTable["call"]) : null,
      tab: tabs.find((o) => o.tableId === t.id || o.extraTables.includes(t.id)),
    })),
    tabs,
  };
}

export async function tabById(sb: Supabase, branchId: string, orderId: string) {
  const { data, error } = await sb.from("orders").select(TAB_COLUMNS).eq("id", orderId).eq("branch_id", branchId).eq("kind", "cuenta").maybeSingle();
  fail(error);
  return data ? toTab(data as unknown as TabRow) : null;
}

export interface MenuDish {
  id: string;
  name: string;
  category: string;
  /** null: el precio se escribe al pedir. */
  price: number | null;
  /** Porciones que quedan hoy; null: sin tope. */
  left: number | null;
}

/** Lo que se puede pedir en la sucursal; `favorites` son los más pedidos de los últimos 30 días. */
export async function tabMenu(sb: Supabase, branchId: string, today: string) {
  const since = new Date(Date.parse(today) - 30 * 86_400_000).toISOString();
  const [inventory, portions, recent] = await Promise.all([
    sb.from("inventory").select("price, products(id, name, categories(name))").eq("branch_id", branchId),
    sb.from("dish_portions").select("product_id, total, used").eq("branch_id", branchId).eq("day", today),
    sb.from("order_items").select("product_id, qty, order_tickets!inner(sent_at)").eq("branch_id", branchId).is("voided_at", null).gte("order_tickets.sent_at", since).limit(1000),
  ]);
  for (const r of [inventory, portions, recent]) fail(r.error);
  const left = new Map((portions.data ?? []).map((p) => [p.product_id, Math.max(p.total - p.used, 0)]));
  const dishes = (inventory.data ?? [])
    .flatMap((i) =>
      i.products
        ? [{ id: i.products.id, name: i.products.name, category: i.products.categories?.name ?? "Sin categoría", price: i.price === null ? null : Number(i.price), left: left.get(i.products.id) ?? null }]
        : [],
    )
    .sort((a, b) => a.name.localeCompare(b.name, "es"));
  const sold = new Map<string, number>();
  for (const row of recent.data ?? []) if (row.product_id) sold.set(row.product_id, (sold.get(row.product_id) ?? 0) + row.qty);
  const favorites = [...sold].sort((a, b) => b[1] - a[1]).map(([id]) => id).filter((id) => dishes.some((d) => d.id === id)).slice(0, 6);
  return { dishes: dishes as MenuDish[], favorites };
}

// Reportes del salón (dueña) --------------------------------------------------------------------------------------

/** Un plato anulado de una cuenta; `amount` va a precio de venta y `waste` dice si ya se había preparado. */
export interface Void {
  at: string;
  tab: string;
  name: string;
  qty: number;
  amount: number;
  reason: string | null;
  person: string | null;
  waste: boolean;
}

export interface SalonReport {
  waiters: { name: string; tabs: number; total: number; average: number }[];
  voids: Void[];
  /** Minutos promedio de preparación por estación y hora del pedido (hora de Bolivia). */
  prep: { station: string; hour: number; minutes: number; dishes: number }[];
}

export async function salonReport(sb: Supabase, branchId: string, from: string, to: string) {
  const { data, error } = await sb.rpc("salon_report", { p_branch: branchId, p_from: from, p_to: to });
  fail(error);
  return data as unknown as SalonReport;
}

const cents = (n: number) => Math.round(n * 100) / 100;

/** Las anulaciones juntas por motivo o por persona: cuántos platos y cuánto, de mayor a menor monto. */
export function voidsBy(voids: Void[], key: "reason" | "person") {
  const groups = new Map<string, { qty: number; amount: number }>();
  for (const v of voids) {
    const name = v[key]?.trim() || (key === "reason" ? "Sin motivo" : "Sin nombre");
    const g = groups.get(name) ?? { qty: 0, amount: 0 };
    groups.set(name, { qty: g.qty + v.qty, amount: cents(g.amount + Number(v.amount)) });
  }
  return [...groups].map(([name, g]) => ({ name, ...g })).sort((a, b) => b.amount - a.amount);
}

/** El promedio de cada estación en todo el período: cada hora pesa según sus platos. */
export function prepByStation(prep: SalonReport["prep"]) {
  const groups = new Map<string, { dishes: number; minutes: number }>();
  for (const p of prep) {
    const g = groups.get(p.station) ?? { dishes: 0, minutes: 0 };
    groups.set(p.station, { dishes: g.dishes + p.dishes, minutes: g.minutes + p.minutes * p.dishes });
  }
  return [...groups].map(([station, g]) => ({ station, dishes: g.dishes, minutes: Math.round((g.minutes / g.dishes) * 10) / 10 }));
}
