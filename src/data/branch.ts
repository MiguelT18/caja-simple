// Datos de una página de sucursal y de su barra del turno.
import { businessVersion, cached } from "@/lib/cache";
import { addDays, clock, DEFAULT_MARGINS, inShiftWindow, lastWeek, minutesUntilOpen, openFrom, openUntil, today } from "@/lib/dates";
import { closedReason, shiftDate, type BranchHours, type Closure } from "@/lib/schedule";
import { cents, comboStock, shiftCash, sum, totalsBy } from "./cash";
import { COMBO_PARTS, EMPLOYEE_COLUMNS, fail, toCatalogProduct, toEmployee, toShift } from "./mappers";
import { branchHref } from "./routes";
import { membership, type Membership } from "./session";
import { closesOf, headerBackdrop, imageUrls, lastCount, movements } from "./shared";
import type { Category, DaySummary, Product, Sale, ShiftClose } from "./types";

/** Todo lo que necesita una página de sucursal, ya filtrado a esa sucursal. null si no hay acceso. */
/** `range` (ver parseRange) cambia el historial de ventas y gastos; sin él, los últimos 7 días. */
export async function branchContext(locals: App.Locals, businessSlug: string, branchSlug: string, range?: { from: string; to: string }) {
  const m = membership(locals, businessSlug);
  const branch = m?.branches.find((br) => br.slug === branchSlug);
  if (!m || !branch) return null;
  const sb = locals.supabase;
  const day = today();
  const week = lastWeek(day);

  // Turnos, equipo y categorías cambian poco: van a la caché. Stock, cierres y movimientos, siempre frescos.
  const slow = () =>
    Promise.all([
      sb.from("shifts").select("*").eq("branch_id", branch.id).order("position"),
      sb.from("employees").select(EMPLOYEE_COLUMNS).eq("branch_id", branch.id).order("created_at"),
      sb.from("categories").select("id, name").eq("business_id", m.business.id).order("name"),
      sb.from("branch_hours").select("dow, open_time, close_time").eq("branch_id", branch.id),
      // Desde ayer: un turno nocturno abierto pasada la medianoche es del día anterior.
      sb.from("branch_closures").select("*").eq("branch_id", branch.id).gte("day", addDays(day, -1)).order("day").order("created_at"),
    ]).then(([shifts, staff, categories, hours, closures]) => {
      fail(shifts.error);
      fail(staff.error);
      fail(categories.error);
      fail(hours.error);
      fail(closures.error);
      return {
        shifts: shifts.data ?? [],
        staff: staff.data ?? [],
        categories: categories.data ?? [],
        hours: hours.data ?? [],
        closures: closures.data ?? [],
      };
    });
  // Desde el día del turno abierto si es más viejo que la semana: su esperado se calcula con sus movimientos.
  const recent = closesOf(sb, [branch.id], day).then(async (closes) => {
    const openDates = closes.filter((c) => c.status === "en-curso").map((c) => c.business_date);
    const from = [week[0], ...openDates].sort()[0];
    return [closes, await movements(sb, [branch.id], from), from] as const;
  });
  // El rango por defecto de Ventas es la misma semana: si coincide, se reutilizan esos movimientos en vez de pedirlos dos veces.
  const sameWeek = range?.from === week[0] && range?.to === day;
  const [rows, inventory, [closes, moves], soldItems, history, previous, backdrop, reopenRows, extraRows] = await Promise.all([
    cached(`br:${locals.userId}:${branch.id}`, 600, slow, () => [businessVersion(m.business.id)]),
    sb.from("inventory").select(`price, stock, min_stock, products(*, categories(name), ${COMBO_PARTS})`).eq("branch_id", branch.id),
    recent,
    sb
      .from("sale_items")
      .select("qty, unit_price, discount, products(categories(name)), sales!inner(branch_id, business_date)")
      .eq("sales.branch_id", branch.id)
      .eq("sales.business_date", day),
    !range
      ? undefined
      : sameWeek
        ? recent.then(([, moves, from]) => (from === week[0] ? moves : movements(sb, [branch.id], range.from, range.to)))
        : movements(sb, [branch.id], range.from, range.to),
    lastCount(sb, branch.id),
    // Foto del encabezado (PageHeader): junto con lo demás, sin sumar una vuelta a la base.
    headerBackdrop(locals, m, branch),
    // Pedidos de reapertura sin responder (RLS: los propios, o todos si es la dueña).
    sb.from("reopen_requests").select("close_id").eq("branch_id", branch.id).eq("status", "pendiente"),
    // Mis pedidos de horas extra sin usar: esperando respuesta (hasta expires_at) o aceptados (sirven 12 horas, como en private.check_shift_schedule).
    sb
      .from("extra_shift_requests")
      .select("shift_id, status, decided_at, expires_at")
      .eq("branch_id", branch.id)
      .eq("requested_by", locals.userId!)
      .in("status", ["pendiente", "aceptada"])
      .is("used_at", null),
  ]);
  fail(inventory.error);
  fail(reopenRows.error);
  /** Cierres con un pedido de reapertura esperando a la dueña. */
  const reopenPending = new Set((reopenRows.data ?? []).map((r) => r.close_id));
  fail(extraRows.error);
  const extra = extraRows.data ?? [];
  /** Turnos con un pedido de horas extra mío esperando a la dueña → hora en que vence («14:05»). */
  const extraPending = new Map(
    extra.filter((r) => r.status === "pendiente" && Date.parse(r.expires_at) > Date.now()).map((r) => [r.shift_id, clock(r.expires_at)]),
  );
  /** Turnos que la dueña me dejó abrir fuera de horario. */
  const extraAccepted = new Set(
    extra.filter((r) => r.status === "aceptada" && r.decided_at && Date.now() - Date.parse(r.decided_at) < 12 * 60 * 60 * 1000).map((r) => r.shift_id),
  );
  // Mi margen para abrir; `??`: una sesión cacheada de antes de los márgenes no los trae.
  const me = m.employee;
  const margins = { early: me?.openEarlyMin ?? DEFAULT_MARGINS.early, late: me?.openLateMin ?? DEFAULT_MARGINS.late };
  /** ¿Puedo abrir este turno ahora? Dentro de mi margen o con horas extra aceptadas. La base decide igual. */
  // Libreta (plan Gratis): sin empleados, la dueña opera la caja sin horario (private.owner_runs_cash).
  const ownerRuns = m.role === "dueño" && m.business.plan === "Gratis";
  const canOpenNow = (s: { id: string; start: string; end: string }) => ownerRuns || extraAccepted.has(s.id) || inShiftWindow(s, margins);
  fail(soldItems.error);
  const shiftRows = { data: rows.shifts };
  const staffRows = { data: rows.staff };
  const categoryRows = { data: rows.categories };

  const allShifts = (shiftRows.data ?? []).map(toShift);
  const shifts = allShifts.filter((s) => !s.archived);
  const images = await imageUrls(sb, (inventory.data ?? []).map((i) => i.products?.image_path ?? null));
  const products: Product[] = (inventory.data ?? [])
    .flatMap((i) => (i.products ? [{ ...toCatalogProduct(i.products, images), price: i.price === null ? null : Number(i.price), stock: i.stock, minStock: i.min_stock }] : []))
    .sort((a, b) => a.name.localeCompare(b.name, "es"));
  // Un combo alcanza para lo que alcancen sus productos en esta sucursal.
  const stockHere = new Map(products.map((p) => [p.id, p.stock]));
  for (const p of products) if (p.components) p.stock = comboStock(p.components, (id) => stockHere.get(id));
  const categories: Category[] = categoryRows.data ?? [];
  const staff = (staffRows.data ?? []).map(toEmployee);
  const hhmm = (t: string | null) => t && t.slice(0, 5);
  // `?? []`: lo guardado en la caché antes de los días hábiles no los trae.
  const hours: BranchHours[] = (rows.hours ?? []).map((h) => ({ dow: h.dow, open: hhmm(h.open_time), close: hhmm(h.close_time) }));
  const closures: Closure[] = (rows.closures ?? []).map((c) => ({
    id: c.id,
    day: c.day,
    start: hhmm(c.start_time),
    end: hhmm(c.end_time),
    shiftIds: c.shift_ids,
    note: c.note,
  }));
  /** Por qué el turno no trabaja si se abre ahora (días hábiles), o null. La base decide igual. */
  const closedNow = (s: (typeof shifts)[number]) => closedReason(s, shiftDate(s), hours, closures);

  const sales = moves.sales.filter((s) => s.date === day);
  const expenses = moves.expenses.filter((g) => g.date === day);

  // Incluye los turnos quitados: las ventas viejas los siguen nombrando.
  const shiftById = (id: string) => allShifts.find((s) => s.id === id)!;
  const productById = (id: string) => products.find((p) => p.id === id);

  const shiftTotals = (shiftId: string) => {
    const cash = shiftCash(closes, moves, shiftId, day);
    const close: ShiftClose = {
      shiftId,
      status: cash.row?.status ?? "pendiente",
      opening: cash.opening,
      difference: cash.row?.status === "cerrado" ? cents(Number(cash.row.counted) - cash.expected) : undefined,
    };
    return {
      close,
      closeId: cash.row?.id,
      openedOn: cash.date,
      openedAt: cash.row?.opened_at,
      sales: cash.sales,
      cash: cash.cash,
      expenses: cash.expenses,
      withdrawals: cash.withdrawals,
      deposits: cash.deposits,
      expected: cash.expected,
    };
  };

  /**
   * ¿Puede esta persona anular o editar el movimiento? Solo para mostrar los botones: la base decide
   * (quien lo registró, mientras ese turno sigue abierto; la dueña no).
   */
  const canCorrect = (mv: { recordedById: string | null; shiftId: string; date: string; voided: number | null }) =>
    mv.voided === null &&
    mv.recordedById === locals.userId &&
    closes.some((c) => c.status === "en-curso" && c.shift_id === mv.shiftId && c.business_date === mv.date);

  /** Una venta la anula quien la registró o la dueña, mientras su turno sigue abierto (como en void_sale). */
  const canVoidSale = (s: { recordedById: string | null; shiftId: string; date: string; voided: number | null }) =>
    canCorrect(s) ||
    (m.role === "dueño" && s.voided === null && closes.some((c) => c.status === "en-curso" && c.shift_id === s.shiftId && c.business_date === s.date));

  /**
   * Comprobante de una venta por QR o transferencia: su enlace, si falta, y si esta persona lo puede adjuntar
   * (solo para mostrar el botón: la base decide; quien la registró o la dueña).
   */
  const receiptOf = (s: Sale, urls: Map<string, string>) => {
    const missing = s.payment !== "efectivo" && !s.receiptPath && s.voided === null;
    return {
      receipt: s.receiptPath ? urls.get(s.receiptPath) : undefined,
      missingReceipt: missing,
      canAttach: missing && (m.role === "dueño" || s.recordedById === locals.userId),
    };
  };

  const weekSummary: DaySummary[] = week.map((date) => ({
    date,
    sales: sum(moves.sales.filter((s) => s.date === date).map((s) => s.total)),
    expenses: sum(moves.expenses.filter((g) => g.date === date).map((g) => g.amount)),
  }));

  const salesByCategory = () =>
    totalsBy(
      (soldItems.data ?? []).map((item): [string, number] => [item.products?.categories?.name ?? "Sin categoría", item.qty * Number(item.unit_price) - Number(item.discount)]),
    );

  // El turno abierto es el que se usa al registrar una venta o un gasto.
  const openClose = closes.find((c) => c.status === "en-curso");
  const currentShift = openClose ? shiftById(openClose.shift_id) : undefined;
  // Un mesero trabaja aquí pero no opera la caja.
  const works = ownerRuns || (m.employee?.branchId === branch.id && m.employee.handlesCash);
  /** Los turnos que puedo abrir: los míos o, en Libreta, la dueña cualquiera de la sucursal. */
  const myShiftIds = ownerRuns ? shifts.map((s) => s.id) : works ? (m.employee?.shiftIds ?? []) : [];
  // Vende solo en su turno: uno de los suyos o el que abrió ella (la base lo exige, require_open_shift).
  const canSell = !!openClose && works && (openClose.opened_by === locals.userId || (m.employee?.shiftIds ?? []).includes(openClose.shift_id));

  return {
    ...m,
    membership: m,
    /** ¿Opera la caja aquí? Con ficha activa en esta sucursal, o la dueña en Libreta (la base decide igual). */
    works,
    /** La dueña en Libreta: abre la caja a cualquier hora, en cualquier turno. */
    ownerRuns,
    myShiftIds,
    /** ¿Vende en el turno abierto? Es suyo (asignado o lo abrió); si es de otra persona, no. */
    canSell,
    backdrop,
    branch,
    today: day,
    shifts,
    hours,
    closures,
    closedNow,
    currentShift,
    products,
    categories,
    employees: staff,
    sales,
    expenses,
    salesHistory: (history ?? moves).sales,
    expenseHistory: (history ?? moves).expenses,
    withdrawalHistory: (history ?? moves).withdrawals,
    /** Lo contado en el último cierre de la sucursal: la apertura sugerida del siguiente turno. */
    lastCount: previous && { counted: previous.counted, shiftName: shiftById(previous.shiftId)?.name },
    salesTotal: sum(sales.map((s) => s.total)),
    expensesTotal: sum(expenses.map((g) => g.amount)),
    weekSummary,
    shiftById,
    productById,
    shiftTotals,
    reopenPending,
    extraPending,
    extraAccepted,
    margins,
    canOpenNow,
    canCorrect,
    canVoidSale,
    receiptOf,
    salesByCategory,
  };
}

/** Lo que muestra la barra del turno (abajo, en toda página de sucursal): el turno abierto o cómo abrir uno. */
export function shiftBarData(ctx: NonNullable<Awaited<ReturnType<typeof branchContext>>>) {
  const href = (section: string) => branchHref(ctx.business, ctx.branch, section);
  const shift = ctx.currentShift;
  // La foto de la sucursal (la misma del encabezado) en el arte de la barra.
  const image = "image" in ctx.backdrop ? ctx.backdrop.image : undefined;
  if (!shift) {
    // Quien no trabaja aquí (la dueña sin ficha en la sucursal) solo mira. Quien trabaja ve solo su turno, y solo el que
    // está en su horario: se abre o, si ya se cerró hoy, pide reabrirlo (la dueña decide). Fuera de horario, desde cuándo.
    // La base decide igual (horario y turno propio): su error sale en un toast.
    if (!ctx.works) return { branchName: ctx.branch.name, image, shiftsHref: href("turnos"), readonly: true };
    const candidates = ctx.shifts.filter((s) => ctx.myShiftIds.includes(s.id) && (ctx.ownerRuns || !ctx.closedNow(s)));
    const now = candidates.find((s) => ctx.canOpenNow(s));
    if (!now) {
      // El próximo en abrirse; fuera de horario se puede pedir abrirlo como horas extra (la dueña decide).
      const next = [...candidates].sort((a, b) => minutesUntilOpen(a, ctx.margins) - minutesUntilOpen(b, ctx.margins)).at(0);
      return {
        branchName: ctx.branch.name, image, shiftsHref: href("turnos"),
        wait: next && {
          shiftId: next.id, shiftName: next.name, from: openFrom(next, ctx.margins), until: openUntil(next, ctx.margins),
          extraPending: ctx.extraPending.get(next.id),
        },
      };
    }
    const closed = ctx.shiftTotals(now.id);
    if (closed.close.status === "cerrado" && closed.closeId) {
      return {
        branchName: ctx.branch.name, image, shiftsHref: href("turnos"),
        reopen: { closeId: closed.closeId, shiftName: now.name, pending: ctx.reopenPending.has(closed.closeId) },
      };
    }
    return {
      branchName: ctx.branch.name, image, shiftsHref: href("turnos"),
      open: {
        branchId: ctx.branch.id,
        shifts: [{ id: now.id, name: now.name, start: now.start, end: now.end, selected: true }],
        opening: ctx.lastCount?.counted,
      },
    };
  }
  const totals = ctx.shiftTotals(shift.id);
  return {
    branchName: ctx.branch.name,
    image,
    shiftsHref: href("turnos"),
    // Quien no trabaja aquí ve la caja del turno, sin registrar venta.
    // Vende solo quien tiene este turno (asignado o lo abrió).
    saleHref: ctx.canSell ? href("registrar-venta") : undefined,
    shift: { name: shift.name, tone: shift.tone, start: shift.start, end: shift.end },
    openedOn: totals.openedOn,
    // Un turno olvidado: más de 24 h abierto.
    stale: !!totals.openedAt && Date.now() - Date.parse(totals.openedAt) > 24 * 60 * 60 * 1000,
    opening: totals.close.opening,
    sales: totals.sales,
    cash: totals.cash,
    expenses: totals.expenses,
    withdrawals: totals.withdrawals,
    deposits: totals.deposits,
    expected: totals.expected,
  };
}

export type ShiftBarData = ReturnType<typeof shiftBarData>;

/** Quién trabaja en la sucursal: la dueña primero y las empleadas activas, sin correos (private.branch_team). */
export async function branchTeam(locals: App.Locals, m: Membership, branchId: string) {
  const rows = await cached(
    `team:${locals.userId}:${branchId}`,
    600,
    async () => {
      const { data, error } = await locals.supabase.rpc("branch_team", { p_branch: branchId });
      fail(error);
      return data ?? [];
    },
    () => [businessVersion(m.business.id)],
  );
  return rows.map((r) => ({
    personId: r.person_id,
    firstName: r.first_name,
    lastName: r.last_name,
    avatarUrl: r.avatar_url ?? undefined,
    jobTitle: r.job_title ?? "",
    shiftIds: r.shift_ids,
    isOwner: r.is_owner,
  }));
}
