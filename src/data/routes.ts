// Rutas de /app y el color de cada sucursal (ver docs/modelo-de-datos.md › Rutas).
import type { Membership, Role } from "./session";
import type { Branch, Business, Notification } from "./types";

export const businessHref = (b: Business) => `/app/${b.slug}`;
export const branchHref = (b: Business, br: Branch, section = "") => `/app/${b.slug}/sucursales/${br.slug}${section && `/${section}`}`;

/** Quien atiende mesas y no maneja dinero (employees.handles_cash = false). */
export const isWaiter = (m: Membership) => m.role === "empleado" && m.employee?.handlesCash === false;

/** Las secciones de sucursal de un mesero: las demás muestran dinero. */
export const WAITER_SECTIONS = ["mesas", "equipo"];

/** Dónde entra cada rol: la dueña al resumen del negocio; la empleada a registrar venta en su sucursal; el mesero, a las mesas. */
export const entryHref = (m: Membership) =>
  m.role === "dueño" || !m.branches[0] ? businessHref(m.business) : branchHref(m.business, m.branches[0], isWaiter(m) ? "mesas" : "registrar-venta");

/** Secciones de sucursal que ve cada rol ("" es el resumen de la sucursal). */
export const branchSections = (role: Role) =>
  role === "dueño"
    ? ["", "registrar-venta", "mesas", "ventas", "gastos", "inventario", "turnos", "reportes", "pedidos", "por-pagar"]
    : ["registrar-venta", "mesas", "ventas", "gastos", "inventario", "turnos", "equipo", "pedidos", "por-pagar"];

/** Color de una sucursal: el mismo que en «Sucursales» (por su orden en el negocio). */
export const branchColor = (m: Membership, branchId: string) => colorAt(Math.max(0, m.branches.findIndex((b) => b.id === branchId)));

/** Uno de los 6 colores de sucursal, por posición. */
export const colorAt = (index: number) => `var(--color-branch-${(index % 6) + 1})`;

/**
 * A dónde lleva tocar un aviso: a la sección que trata (Turnos, Inventario, Empleados, Plan) de su sucursal o de su
 * negocio, según el rol. Sin un negocio donde estés (una invitación sin aceptar), no lleva a ningún lado.
 */
export function notificationHref(n: Notification, memberships: Membership[]): string | undefined {
  // Una versión nueva de la app no es de ningún negocio: lleva a su sección en Novedades.
  if (n.kind === "app_release") return `/app/novedades#v${n.data.version}`;
  const m = memberships.find((x) => x.business.id === n.businessId);
  if (!m) return undefined;
  const branch = m.branches.find((b) => b.id === n.branchId);
  const owner = m.role === "dueño";
  const inBranch = (section: string) => (branch ? branchHref(m.business, branch, section) : owner ? businessHref(m.business) : entryHref(m));
  switch (n.kind) {
    case "shift_reminder":
    case "shift_late":
    case "shift_opened_late":
    case "shift_opened_early":
    case "extra_shift_request":
    case "extra_shift_answer":
    case "shift_overdue":
    case "shift_closing":
    case "shift_closed":
    case "cash_mismatch":
    case "reopen_request":
    case "reopen_answer":
    case "reopen_sent":
      return inBranch("turnos");
    case "stock_request":
    case "stock_answer":
    case "stock_delivery":
    case "stock_received":
    case "stock_move":
      return inBranch("inventario");
    case "expense_added":
    case "cash_withdrawal":
      return inBranch("gastos");
    case "sale_voided":
      return inBranch("ventas");
    case "dish_ready":
    case "void_request":
      // La cuenta de la mesa; si ya se cobró, su página lo dice.
      return inBranch(n.data.order_id ? `mesas/${n.data.order_id}` : "mesas");
    case "table_call":
      return inBranch("mesas");
    case "category_request":
    case "category_answer":
    case "fixed_change_request":
    case "fixed_change_answer":
      return inBranch("por-pagar");
    case "low_stock":
      return branch ? branchHref(m.business, branch, "inventario") : owner ? `${businessHref(m.business)}/catalogo` : entryHref(m);
    case "shift_change":
    case "invitation_answer":
    case "join_request":
      return owner ? `${businessHref(m.business)}/empleados` : entryHref(m);
    case "ai_ideas_ready":
      // Las ideas están en el Resumen del negocio.
      return owner ? businessHref(m.business) : entryHref(m);
    case "wa_handoff":
      return owner ? `${businessHref(m.business)}/whatsapp` : entryHref(m);
    case "plan_expiring":
    case "plan_expired":
      return owner ? `${businessHref(m.business)}/plan` : entryHref(m);
    default:
      // Invitación aceptada, pedido para unirse aceptado, negocio traspasado: a la entrada de ese negocio.
      return entryHref(m);
  }
}
