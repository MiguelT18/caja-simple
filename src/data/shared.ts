// Consultas que usan tanto la página de sucursal como la del negocio.
import { getMany, recorderKey, setMany } from "@/lib/cache";
import { clock } from "@/lib/dates";
import type { Supabase } from "@/lib/supabase";
import { fail } from "./mappers";
import type { Membership } from "./session";
import { cents, shiftCash } from "./cash";
import type { Branch, Business, ClosedShift, Deposit, Expense, Order, Withdrawal, Recorder, Sale, SaleInvoice, SaleLine, StockDelivery, StockMove, StockRequest } from "./types";

/**
 * Nombres de quienes registraron movimientos. RLS solo deja ver a quien comparte negocio; los ids salen de filas que RLS
 * ya dejó leer. Casi no cambian: van a Redis un día (`name:<id>`, «nombre\tapellido»; texto plano para que Upstash no lo
 * convierta en JSON). Cambiar el nombre o borrar la cuenta borra la clave (actions/account.ts).
 */
export async function recorders(sb: Supabase, ids: (string | null)[]) {
  const unique = [...new Set(ids.filter((id): id is string => !!id))];
  const map = new Map<string, Recorder>();
  if (unique.length === 0) return map;
  const hits = await getMany(unique.map(recorderKey));
  unique.forEach((id, i) => {
    const hit = hits[i];
    if (typeof hit !== "string") return;
    const [firstName, lastName = ""] = hit.split("\t");
    map.set(id, { firstName, lastName });
  });
  const missing = unique.filter((id) => !map.has(id));
  if (missing.length === 0) return map;
  const { data, error } = await sb.from("profiles").select("id, first_name, last_name").in("id", missing);
  fail(error);
  for (const p of data ?? []) map.set(p.id, { firstName: p.first_name, lastName: p.last_name });
  await setMany((data ?? []).map((p) => [recorderKey(p.id), `${p.first_name}\t${p.last_name}`]), 24 * 60 * 60);
  return map;
}
export const unknownRecorder: Recorder = { firstName: "—", lastName: "" };

/**
 * URL firmada para cada foto (los buckets son privados). Por defecto vale un día: la misma URL todo el día deja que
 * el navegador reuse la foto y que Vender, abierta un turno entero, no se quede con enlaces vencidos.
 */
export async function imageUrls(sb: Supabase, paths: (string | null | undefined)[], bucket = "product-images", hours = 24) {
  const list = [...new Set(paths.filter((p): p is string => !!p))];
  const map = new Map<string, string>();
  if (list.length === 0) return map;
  // Se guardan en Redis hasta 10 min antes de vencer. Las rutas solo salen de filas que RLS ya dejó leer.
  const key = (path: string) => `img:${bucket}:${path}`;
  const hits = await getMany(list.map(key));
  list.forEach((path, i) => hits[i] && map.set(path, hits[i]));
  const missing = list.filter((path) => !map.has(path));
  if (missing.length === 0) return map;
  const { data } = await sb.storage.from(bucket).createSignedUrls(missing, hours * 60 * 60);
  const fresh: [string, string][] = [];
  for (const item of data ?? [])
    if (item.signedUrl && item.path) {
      map.set(item.path, item.signedUrl);
      fresh.push([key(item.path), item.signedUrl]);
    }
  await setMany(fresh, (hours * 60 - 10) * 60);
  return map;
}

/** Logos de los negocios (enlaces firmados por un día), por id de negocio. Solo pide los que tienen logo. */
export async function businessImages(locals: App.Locals, businesses: Business[]) {
  const urls = await imageUrls(locals.supabase, businesses.map((b) => b.imagePath), "branch-images");
  return new Map(businesses.flatMap((b) => (b.imagePath && urls.has(b.imagePath) ? [[b.id, urls.get(b.imagePath)!]] : [])));
}

/**
 * Foto de fondo del encabezado: la de la sucursal (si se pasa) o la del negocio, con su view-transition-name.
 * Sin foto, nada: el encabezado queda con su degradado de siempre.
 */
export async function headerBackdrop(locals: App.Locals, m: Membership, branch?: Branch) {
  const owner = branch ?? m.business;
  if (!owner.imagePath) return {};
  const url = (await imageUrls(locals.supabase, [owner.imagePath], "branch-images")).get(owner.imagePath);
  return url ? { image: url, transition: `${branch ? "branch" : "biz"}-${owner.id}` } : {};
}

/** Fotos de las fachadas de un negocio (enlaces firmados por un día), por id de sucursal. Solo pide las que tienen foto. */
export async function branchImages(locals: App.Locals, m: Pick<Membership, "branches">) {
  const urls = await imageUrls(locals.supabase, m.branches.map((b) => b.imagePath), "branch-images");
  return new Map(m.branches.flatMap((b) => (b.imagePath && urls.has(b.imagePath) ? [[b.id, urls.get(b.imagePath)!]] : [])));
}

/** Enlaces firmados de los comprobantes de esas ventas, por ruta. */
// Una hora: son comprobantes de pago.
export const receiptUrls = (sb: Supabase, sales: Sale[]) => imageUrls(sb, sales.map((s) => s.receiptPath), "sale-receipts", 1);

/** Ventas, gastos y retiros de la dueña desde `from` (y hasta `to`, si viene) en esas sucursales. */
export async function movements(sb: Supabase, branchIds: string[], from: string, to?: string) {
  // Sin `to`, hasta hoy: ningún movimiento tiene un día del negocio futuro.
  const until = to ?? "9999-12-31";
  const [sales, expenses, withdrawals, deposits] = await Promise.all([
    sb.from("sale_totals").select("*").in("branch_id", branchIds).gte("business_date", from).lte("business_date", until).order("occurred_at", { ascending: false }),
    sb.from("expenses").select("*").in("branch_id", branchIds).gte("business_date", from).lte("business_date", until).order("occurred_at", { ascending: false }),
    sb.from("cash_withdrawals").select("*").in("branch_id", branchIds).gte("business_date", from).lte("business_date", until).order("occurred_at", { ascending: false }),
    sb.from("order_deposits").select("order_id, branch_id, business_date, shift_id, kind, amount, payment_method").in("branch_id", branchIds).gte("business_date", from).lte("business_date", until),
  ]);
  fail(deposits.error);
  fail(sales.error);
  fail(expenses.error);
  fail(withdrawals.error);
  const people = await recorders(sb, [...(sales.data ?? []), ...(expenses.data ?? []), ...(withdrawals.data ?? [])].map((m) => m.recorded_by));
  const recordedBy = (id: string | null) => (id && people.get(id)) || unknownRecorder;

  const saleList: Sale[] = (sales.data ?? []).map((s) => ({
    id: s.sale_id,
    branchId: s.branch_id,
    date: s.business_date,
    time: clock(s.occurred_at),
    at: s.occurred_at,
    shiftId: s.shift_id,
    recordedBy: recordedBy(s.recorded_by),
    recordedById: s.recorded_by,
    items: s.items ?? 0,
    // Anulada: no suma en ningún total, pero se sigue viendo con lo que valía.
    total: s.voided_at ? 0 : Number(s.total ?? 0),
    voided: s.voided_at ? Number(s.total ?? 0) : null,
    payment: s.payment_method ?? "efectivo",
    cashPart: s.voided_at ? 0 : Number(s.cash_part ?? 0),
    receiptPath: s.receipt_path ?? null,
  }));
  const expenseList: Expense[] = (expenses.data ?? []).map((g) => ({
    id: g.id,
    branchId: g.branch_id,
    date: g.business_date,
    time: clock(g.occurred_at),
    shiftId: g.shift_id,
    recordedBy: recordedBy(g.recorded_by),
    recordedById: g.recorded_by,
    concept: g.concept,
    category: g.category,
    amount: g.voided_at ? 0 : Number(g.amount),
    voided: g.voided_at ? Number(g.amount) : null,
    owedOn: g.owed_on,
  }));
  const withdrawalList: Withdrawal[] = (withdrawals.data ?? []).map((w) => ({
    id: w.id,
    branchId: w.branch_id,
    date: w.business_date,
    time: clock(w.occurred_at),
    shiftId: w.shift_id,
    recordedBy: recordedBy(w.recorded_by),
    recordedById: w.recorded_by,
    note: w.note,
    amount: w.voided_at ? 0 : Number(w.amount),
    voided: w.voided_at ? Number(w.amount) : null,
  }));
  const depositList: Deposit[] = (deposits.data ?? []).map((d) => ({
    orderId: d.order_id,
    branchId: d.branch_id,
    date: d.business_date,
    shiftId: d.shift_id,
    kind: d.kind as Deposit["kind"],
    amount: Number(d.amount),
    payment: d.payment_method,
  }));
  return { sales: saleList, expenses: expenseList, withdrawals: withdrawalList, deposits: depositList };
}

/** Cierres de hoy y los que siguen abiertos de otro día (un turno nocturno abierto ayer). */
export async function closesOf(sb: Supabase, branchIds: string[], date: string) {
  const { data, error } = await sb
    .from("shift_closes")
    .select("*")
    .in("branch_id", branchIds)
    .or(`business_date.eq.${date},status.eq.en-curso`);
  fail(error);
  return data ?? [];
}

/** Lo que se vendió en cada venta de la sucursal entre `from` y `to`, por id de venta. */
export async function saleLines(sb: Supabase, branchId: string, from: string, to: string) {
  const { data, error } = await sb
    .from("sale_items")
    .select("sale_id, qty, unit_price, discount, products(name, sin_activity_code, sin_product_code, sin_unit_code), promotions(name), sales!inner(branch_id, business_date)")
    .eq("sales.branch_id", branchId)
    .gte("sales.business_date", from)
    .lte("sales.business_date", to);
  fail(error);
  const map = new Map<string, SaleLine[]>();
  for (const i of data ?? [])
    map.set(i.sale_id, [
      ...(map.get(i.sale_id) ?? []),
      {
        name: i.products?.name ?? "Producto quitado",
        qty: i.qty,
        price: Number(i.unit_price),
        discount: Number(i.discount),
        promo: i.promotions?.name ?? null,
        sinActivityCode: i.products?.sin_activity_code ?? undefined,
        sinProductCode: i.products?.sin_product_code ?? undefined,
        sinUnitCode: i.products?.sin_unit_code ?? undefined,
      },
    ]);
  return map;
}

/** A nombre de quién va la factura de cada venta de la sucursal entre `from` y `to` (las que la pidieron), por id de venta. */
export async function saleInvoices(sb: Supabase, branchId: string, from: string, to: string) {
  const { data, error } = await sb
    .from("sale_invoices")
    .select("sale_id, customer_tax_id, customer_name, status, invoice_number, sales!inner(branch_id, business_date)")
    .eq("sales.branch_id", branchId)
    .gte("sales.business_date", from)
    .lte("sales.business_date", to);
  fail(error);
  return new Map(
    (data ?? []).map((r): [string, SaleInvoice] => [
      r.sale_id,
      { taxId: r.customer_tax_id, name: r.customer_name, status: r.status as SaleInvoice["status"], number: r.invoice_number ?? undefined },
    ]),
  );
}

export const CLOSES_PAGE_SIZE = 10;

/** Una página de cierres de turno terminados entre `from` y `to`, con quién abrió, quién cerró y la diferencia, y cuántos hay en total. Los más recientes primero. */
export async function closesBetween(sb: Supabase, branchId: string, from: string, to: string, page = 1) {
  const start = (page - 1) * CLOSES_PAGE_SIZE;
  const [{ data, error, count }, moves] = await Promise.all([
    sb
      .from("shift_closes")
      .select("*", { count: "exact" })
      .eq("branch_id", branchId)
      .eq("status", "cerrado")
      .gte("business_date", from)
      .lte("business_date", to)
      .order("business_date", { ascending: false })
      .order("closed_at", { ascending: false })
      .order("id")
      .range(start, start + CLOSES_PAGE_SIZE - 1),
    movements(sb, [branchId], from, to),
  ]);
  // Una página que ya no existe (enlace viejo o rango más corto): PostgREST responde 416; se muestra la primera.
  if (error?.code === "PGRST103" && page > 1) return closesBetween(sb, branchId, from, to, 1);
  fail(error);
  const rows = data ?? [];
  const people = await recorders(sb, rows.flatMap((c) => [c.opened_by, c.closed_by]));
  const name = (id: string | null) => (id && people.get(id)?.firstName) || "—";
  const closes = rows.map((c): ClosedShift => {
    const cash = shiftCash([c], moves, c.shift_id, c.business_date);
    return {
      id: c.id,
      shiftId: c.shift_id,
      date: c.business_date,
      closedAt: c.closed_at,
      openedBy: name(c.opened_by),
      closedBy: name(c.closed_by),
      closedById: c.closed_by,
      expected: cash.expected,
      counted: Number(c.counted),
      difference: cents(Number(c.counted) - cash.expected),
      note: c.note,
      reopened: c.reopened_at !== null,
    };
  });
  return { closes, total: count ?? 0, page };
}

/** Entradas, mermas y ajustes de stock de la sucursal, los más recientes primero (máximo 200). */
export async function stockMoves(sb: Supabase, branchId: string) {
  const { data, error } = await sb
    .from("stock_movements")
    .select("id, kind, qty, reason, loss_kind, note, recorded_by, approved_by, occurred_at, products(name)")
    .eq("branch_id", branchId)
    .order("occurred_at", { ascending: false })
    .limit(200);
  fail(error);
  const people = await recorders(sb, (data ?? []).flatMap((m) => [m.recorded_by, m.approved_by]));
  return (data ?? []).map(
    (m): StockMove => ({
      id: m.id,
      kind: m.kind,
      qty: m.qty,
      reason: m.reason,
      lossKind: m.loss_kind,
      note: m.note,
      product: m.products?.name ?? "Producto quitado",
      by: (m.recorded_by && people.get(m.recorded_by)?.firstName) || "—",
      approvedBy: (m.approved_by && people.get(m.approved_by)?.firstName) || null,
      at: m.occurred_at,
    }),
  );
}

/** Entradas que pidieron las empleadas y esperan a la dueña (RLS: la dueña ve todas; la empleada, las suyas). */
export async function stockRequests(sb: Supabase, branchId: string, userId: string) {
  const { data, error } = await sb
    .from("stock_requests")
    .select("id, qty, reason, requested_by, created_at, products(name)")
    .eq("branch_id", branchId)
    .eq("status", "pendiente")
    .order("created_at");
  fail(error);
  const people = await recorders(sb, (data ?? []).map((r) => r.requested_by));
  return (data ?? []).map(
    (r): StockRequest => ({
      id: r.id,
      product: r.products?.name ?? "Producto quitado",
      qty: r.qty,
      reason: r.reason,
      by: (r.requested_by && people.get(r.requested_by)?.firstName) || "—",
      mine: r.requested_by === userId,
      at: r.created_at,
    }),
  );
}

/** Stock que la dueña envió a la sucursal y todavía nadie de ahí confirmó (RLS: la dueña y quien trabaja ahí). */
export async function stockDeliveries(sb: Supabase, branchId: string) {
  const { data, error } = await sb
    .from("stock_deliveries")
    .select("id, qty, reason, sent_by, created_at, products(name)")
    .eq("branch_id", branchId)
    .eq("status", "pendiente")
    .order("created_at");
  fail(error);
  const people = await recorders(sb, (data ?? []).map((d) => d.sent_by));
  return (data ?? []).map(
    (d): StockDelivery => ({
      id: d.id,
      product: d.products?.name ?? "Producto quitado",
      qty: d.qty,
      reason: d.reason,
      by: (d.sent_by && people.get(d.sent_by)?.firstName) || "—",
      at: d.created_at,
    }),
  );
}

/** El último monto contado al cerrar un turno en la sucursal: el siguiente turno parte de ahí. */
export async function lastCount(sb: Supabase, branchId: string) {
  const { data, error } = await sb
    .from("shift_closes")
    .select("counted, shift_id")
    .eq("branch_id", branchId)
    .eq("status", "cerrado")
    .order("closed_at", { ascending: false })
    .limit(1)
    .maybeSingle();
  fail(error);
  return data ? { counted: Number(data.counted), shiftId: data.shift_id } : undefined;
}

/** Pedidos abiertos de la sucursal (sin cobrar), los más antiguos primero. Nunca van a la caché. */
export async function openOrders(sb: Supabase, branchId: string): Promise<Order[]> {
  const { data, error } = await sb
    .from("orders")
    .select("id, label, items, phone, due_on, delivery, order_deposits(amount, to_owner)")
    .eq("branch_id", branchId)
    // Las cuentas de mesa (kind «cuenta») viven en Mesas, no entre los pedidos.
    .eq("kind", "encargo")
    .is("sale_id", null)
    .order("created_at");
  fail(error);
  return (data ?? []).map((o) => ({
    id: o.id,
    label: o.label,
    items: o.items as Order["items"],
    phone: o.phone,
    dueOn: o.due_on,
    delivery: o.delivery,
    deposit: cents(o.order_deposits.reduce((s, d) => s + Number(d.amount), 0)),
    ownerDeposit: cents(o.order_deposits.reduce((s, d) => s + (d.to_owner ? Number(d.amount) : 0), 0)),
  }));
}

/** Nombre del pedido de cada venta cobrada como pedido, por id de venta, entre `from` y `to` (fecha de caja). */
export async function orderLabels(sb: Supabase, branchId: string, from: string, to: string) {
  const { data, error } = await sb
    .from("orders")
    .select("sale_id, label, sales!inner(business_date)")
    .eq("branch_id", branchId)
    .gte("sales.business_date", from)
    .lte("sales.business_date", to);
  fail(error);
  return new Map((data ?? []).map((o) => [o.sale_id!, o.label]));
}
