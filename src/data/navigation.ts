import { CalendarCheck, ClipboardList, Megaphone, MessageCircle, BadgePercent, Gem, CalendarClock, HandCoins, BriefcaseBusiness, Search, ChartColumn, ChartLine, Clock, LayoutDashboard, Package, Receipt, ShoppingCart, Users, Wallet, Boxes, Settings, UserRound, LifeBuoy, Inbox, UtensilsCrossed } from "@lucide/astro";
import { catalogLabel } from "./kinds";
import { planLimits } from "./plans";
import type { Branch } from "./types";
import { branchHref, businessHref, type Membership } from "./queries";
import { isWaiter, WAITER_SECTIONS } from "./routes";

/** Secciones del panel lateral según dónde está la persona y su rol en ese negocio. */
export function appNav(m?: Membership, branch?: Branch, affiliate = false, shiftMode = false) {
  if (!m)
    return [
      {
        key: "account",
        title: "Cuenta",
        items: [
          { id: "negocios", label: "Tus negocios", href: "/app", icon: BriefcaseBusiness },
          { id: "buscar", label: "Buscar", href: "/app/buscar", icon: Search },
          { id: "bandeja", label: "Bandeja", href: "/app/bandeja", icon: Inbox },
          { id: "cuenta", label: "Tu cuenta", href: "/app/cuenta", icon: UserRound },
          ...(affiliate ? [{ id: "afiliado", label: "Afiliados", href: "/app/cuenta/afiliado", icon: HandCoins }] : []),
          { id: "novedades", label: "Novedades", href: "/app/novedades", icon: Megaphone },
          { id: "ayuda", label: "Ayuda y comentarios", href: "/app/ayuda", icon: LifeBuoy },
        ],
      },
    ];

  const sections = [];
  if (branch) {
    const href = (section?: string) => branchHref(m.business, branch, section);
    sections.push({
      key: "branch",
      title: branch.name,
      items: [
        // Vende quien trabaja en la sucursal; la dueña, solo si se agregó como empleada ahí.
        ...(m.role !== "dueño" || m.employee?.branchId === branch.id ? [{ id: "vender", label: "Vender", href: href("registrar-venta"), icon: ShoppingCart }] : []),
        ...(m.role === "dueño" ? [{ id: "resumen", label: "Resumen", href: href(), icon: LayoutDashboard }] : []),
        // Mesas y comandas: restaurantes.
        ...(m.business.kind === "restaurante" ? [{ id: "mesas", label: "Mesas", href: href("mesas"), icon: UtensilsCrossed }] : []),
        { id: "ventas", label: "Ventas", href: href("ventas"), icon: Receipt },
        { id: "gastos", label: "Gastos", href: href("gastos"), icon: Wallet },
        { id: "inventario", label: "Inventario", href: href("inventario"), icon: Boxes },
        { id: "turnos", label: "Turnos", href: href("turnos"), icon: Clock },
        ...(m.role === "dueño" ? [{ id: "reportes", label: "Reportes", href: href("reportes"), icon: ChartLine }] : []),
        // La dueña ve y administra a su equipo en Empleados; la empleada, quién trabaja en su sucursal.
        ...(m.role !== "dueño" ? [{ id: "equipo", label: "Equipo", href: href("equipo"), icon: Users }] : []),
        // Encargos y lo que falta pagar son de cada sucursal: quedan dentro de ella, para todos.
        { id: "pedidos", label: "Pedidos", href: href("pedidos"), icon: ClipboardList },
        { id: "por-pagar", label: "Por pagar", href: href("por-pagar"), icon: CalendarClock },
      ],
    });
    // Un mesero no maneja dinero: solo las mesas y su equipo.
    if (isWaiter(m)) {
      sections[0].items = sections[0].items.filter((item) => WAITER_SECTIONS.includes(item.id));
      return sections;
    }
    // Modo turno: solo lo del día a día, y sin la sección del negocio.
    if (shiftMode) {
      const keep = ["vender", "mesas", "hoy", "inventario", "turnos"];
      const items = [...sections[0].items, { id: "hoy", label: "Hoy", href: href("hoy"), icon: CalendarCheck }];
      sections[0].items = keep.flatMap((id) => items.filter((item) => item.id === id));
      return sections;
    }
  }
  if (m.role === "dueño") {
    const base = businessHref(m.business);
    sections.push({
      key: "business",
      title: m.business.name,
      items: [
        { id: "resumen", label: "Resumen del negocio", href: base, icon: ChartColumn },
        { id: "catalogo", label: catalogLabel(m.business.kind), href: `${base}/catalogo`, icon: Package },
        // Las promociones son de los planes pagos: en Gratis (o con el plan vencido) se ven con candado y la página, bloqueada.
        { id: "promociones", label: "Promociones", href: `${base}/promociones`, icon: BadgePercent, locked: !planLimits[m.business.plan].promotions },
        { id: "empleados", label: "Equipo", href: `${base}/empleados`, icon: Users },
        { id: "whatsapp", label: "WhatsApp", href: `${base}/whatsapp`, icon: MessageCircle },
        { id: "configuracion", label: "Configuración", href: `${base}/configuracion`, icon: Settings },
        { id: "planes", label: "Planes", href: `${base}/plan`, icon: Gem },
      ],
    });
  }
  return sections;
}

/** Cookie del modo turno («1»): el menú de la sucursal muestra solo Vender, Hoy, Inventario y Turnos. La escribe el Sidebar. */
export const SHIFT_MODE_COOKIE = "modo-turno";

/** Cookie con el orden que la persona eligió arrastrando: { [section.key]: [item.id, …] }. La escribe el Sidebar. */
export const NAV_ORDER_COOKIE = "nav-order";

/** Ordena los ítems de cada sección según la cookie; los que no están en ella (rutas nuevas) quedan al final. */
export function applyNavOrder(sections: ReturnType<typeof appNav>, raw?: string) {
  let order: Record<string, string[]> = {};
  try {
    order = raw ? JSON.parse(raw) : {};
  } catch {
    // Cookie dañada: se usa el orden de siempre.
  }
  return sections.map((section) => {
    const saved = Array.isArray(order[section.key]) ? order[section.key] : [];
    const rank = (id: string) => (saved.includes(id) ? saved.indexOf(id) : saved.length);
    return { ...section, items: section.items.toSorted((a, b) => rank(a.id) - rank(b.id)) };
  });
}
