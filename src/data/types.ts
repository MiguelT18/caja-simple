// Tipos de dominio de la app. Ver docs/modelo-de-datos.md.
// Salen de la base (src/lib/database.types.ts) ya convertidos a la forma que usan las páginas.
import type { BrandColor } from "./brand";
import type { PlanName } from "./plans";

export interface Person {
  id: string;
  firstName: string;
  lastName: string;
  email: string;
  avatarUrl?: string;
  /** Cómo ve las horas de turnos y horarios: «14:00» (24) o «2:00 p. m.» (12). Se cambia en Tu cuenta. */
  timeFormat: import("@/lib/dates").TimeFormat;
}

/** La persona con sesión iniciada; UserCard la muestra. */
export type User = Person;

export interface Business {
  id: string;
  slug: string;
  name: string;
  ownerId: string;
  /** El plan que vale hoy: si `planUntil` ya pasó, Gratis (igual que private.effective_plan). */
  plan: PlanName;
  /** Último día pagado (AAAA-MM-DD); sin él, el plan no vence. */
  planUntil?: string;
  /** El plan es la prueba de 30 días de Negocio (todavía no se pagó). */
  trial?: boolean;
  /** Rubro: solo cambia textos y secciones de la app (ver docs/modelo-de-datos.md › Rubros). */
  kind: BusinessKind;
  /** Logo o foto del negocio, en branch-images (<negocio>/<negocio>.<ext>). */
  imagePath?: string;
  /** A qué se dedica. Obligatoria al crear; los negocios de antes pueden no tenerla todavía. */
  description?: string;
  /** Aparece en Buscar (/app/buscar) y recibe pedidos para unirse. */
  listed: boolean;
  /** Color del negocio, de la paleta de src/data/brand.ts: su acento dentro de la app. */
  color: BrandColor;
  /** Llegó con el link de un afiliado: su primer cobro lleva el descuento de recomendación. */
  referred?: boolean;
  /** Cómo se arma la página de producto en este negocio (tipo por defecto, secciones ocultas, campos propios). */
  productForm: ProductFormConfig;
  /** Datos fiscales para facturar (ver docs/modelo-de-datos.md › Facturación). */
  invoicing: BusinessInvoicing;
}

/** Modalidades de facturación en línea del SIN. */
export type InvoicingMode = "portal_web" | "computarizada_en_linea" | "electronica_en_linea";

export interface BusinessInvoicing {
  /** NIT, solo dígitos. */
  taxId?: string;
  legalName?: string;
  mode?: InvoicingMode;
}

export type BusinessKind = "tienda" | "ropa" | "restaurante";

export interface Branch {
  id: string;
  businessId: string;
  slug: string;
  name: string;
  address: string;
  /** Ruta de la foto de fachada en el bucket branch-images; la URL firmada sale de businessContext. */
  imagePath?: string;
  /** Códigos del SIN para facturar: sucursal (0 = casa matriz) y punto de venta. */
  sinBranchCode?: number;
  sinPosCode?: number;
}

export type ShiftTone = "morning" | "afternoon" | "night";

/** Cada sucursal define sus propios turnos. */
export interface Shift {
  id: string;
  branchId: string;
  name: string;
  start: string; // HH:MM
  // Si es menor que start, el turno termina al día siguiente.
  end: string;
  tone: ShiftTone;
  /** Días ISO (1 = lunes … 7 = domingo) en que trabaja; null = todos. */
  weekdays: number[] | null;
  /** Turno quitado: ya no se usa, pero las ventas viejas lo siguen nombrando. */
  archived?: boolean;
}

export interface Category {
  id: string;
  name: string;
}

/** Producto del catálogo del negocio: se define una sola vez. */
export interface CatalogProduct {
  id: string;
  businessId: string;
  name: string;
  /** La categoría principal: la de los gráficos y reportes. */
  categoryId?: string;
  category?: string;
  /** Otras categorías donde también aparece (filtros y búsqueda); nunca incluye la principal. */
  extraCategoryIds: string[];
  // EAN-13 del envase; los productos a granel o por peso no tienen.
  barcode?: string;
  /** Texto libre de la dueña (hasta 500 caracteres): se ve en el detalle del producto. */
  description?: string;
  /** URL firmada de la foto, si tiene. */
  image?: string;
  /** Si tiene, es un combo: lo que incluye. Al venderse descuenta el stock de cada uno. */
  components?: ComboPart[];
  /** Valores de los campos propios del negocio (ProductFormConfig.fields), por id del campo. */
  attributes: Record<string, string>;
  /** Datos del SIN para facturarlo: actividad económica, código de producto y código de unidad de medida. */
  sinActivityCode?: string;
  sinProductCode?: string;
  sinUnitCode?: number;
}

/** Cómo se vende un producto: con stock contado, sin stock (un plato), con precio al vender (una prenda) o combo. */
export type SaleMode = "stock" | "open" | "free" | "combo";
/** Secciones de la página de producto que el negocio puede ocultar. */
export type ProductSection = "photo" | "barcode" | "description" | "extra" | "fiscal";

export interface ProductField {
  id: string;
  label: string;
  kind: "text" | "number" | "select";
  /** Solo en kind "select". */
  options?: string[];
}

export interface ProductFormConfig {
  defaultMode?: Exclude<SaleMode, "combo">;
  hidden?: ProductSection[];
  fields?: ProductField[];
}

export interface ComboPart {
  productId: string;
  name: string;
  qty: number;
}

/** Producto tal como lo ve una sucursal: el del catálogo con su precio y stock ahí. */
export interface Product extends Omit<CatalogProduct, "businessId"> {
  /** null: el precio se escribe al vender (una prenda única). */
  price: number | null;
  /** null: sin control de stock (un plato, una prenda por tipo); entonces minStock también es null. */
  stock: number | null;
  minStock: number | null;
}

export interface Employee {
  id: string;
  businessId: string;
  branchId: string;
  shiftIds: string[];
  // Cuenta de la persona, si ya la tiene; así una misma persona trabaja en un negocio y lleva otro.
  personId?: string;
  email: string;
  firstName: string;
  lastName: string;
  jobTitle: string;
  /** false: mesero. Atiende mesas; no abre turnos, no vende ni ve el dinero. */
  handlesCash: boolean;
  status: "activo" | "invitado";
  /** Minutos antes del inicio y después del cierre en los que abre sus turnos (los define la dueña). */
  openEarlyMin: number;
  openLateMin: number;
}

/** Quién registró un movimiento: la dueña o alguien del equipo. */
export interface Recorder {
  firstName: string;
  lastName: string;
}

export type PaymentMethod = "efectivo" | "qr" | "transferencia";

export interface Sale {
  id: string;
  branchId: string;
  date: string; // AAAA-MM-DD, día del negocio
  time: string; // HH:MM, hora de Bolivia
  /** Momento exacto (ISO), para «hace X min». */
  at: string;
  shiftId: string;
  recordedBy: Recorder;
  recordedById: string | null;
  items: number;
  /** Lo que cuenta en los totales: 0 si la venta se anuló. */
  total: number;
  /** Lo que se anuló (el total original), o null. */
  voided: number | null;
  payment: PaymentMethod;
  /** Pago combinado: lo que además se pagó en efectivo en una venta por QR o transferencia. */
  cashPart?: number;
  /** Comprobante del pago por QR o transferencia (ruta en el bucket sale-receipts), o null. */
  receiptPath: string | null;
}

export interface SaleLine {
  name: string;
  qty: number;
  price: number;
  /** Lo que descontó la promoción en la línea (Bs); el monto es qty * price - discount. */
  discount: number;
  promo: string | null;
  /** Datos del SIN del producto, para la factura (ver CatalogProduct). */
  sinActivityCode?: string;
  sinProductCode?: string;
  sinUnitCode?: number;
}

/** A nombre de quién va la factura de una venta y si ya se hizo en el Portal del SIN (sale_invoices). */
export interface SaleInvoice {
  taxId: string;
  name: string;
  status: "por_facturar" | "facturada";
  /** Número de la factura en el Portal, cuando ya se facturó. */
  number?: string;
}

export interface ClosedShift {
  id: string;
  shiftId: string;
  date: string;
  closedAt: string | null;
  openedBy: string;
  closedBy: string;
  closedById: string | null;
  expected: number;
  counted: number;
  /** Contado − esperado: positivo sobra, negativo falta. */
  difference: number;
  note: string | null;
  reopened: boolean;
}

/** Tipo de una merma (public.loss_kind). */
export type LossKind = "perdido" | "roto" | "defectuoso" | "vencido" | "otro";
export const LOSS_KINDS: { value: LossKind; label: string }[] = [
  { value: "perdido", label: "Perdido" },
  { value: "roto", label: "Roto" },
  { value: "defectuoso", label: "Defectuoso" },
  { value: "vencido", label: "Vencido" },
  { value: "otro", label: "Otro" },
];

export interface StockMove {
  id: string;
  kind: "entrada" | "merma" | "ajuste";
  /** Con signo: lo que sumó o restó al stock. */
  qty: number;
  reason: string | null;
  /** Qué pasó en una merma (perdido, roto…); null en entradas y ajustes. */
  lossKind: LossKind | null;
  /** Lo que anotó quien recibió el envío. */
  note: string | null;
  product: string;
  by: string;
  /** Quien aceptó la entrada que pidió una empleada. */
  approvedBy: string | null;
  at: string;
}

/** Una entrada de stock que pidió una empleada y espera a la dueña. */
export interface StockRequest {
  id: string;
  product: string;
  qty: number;
  reason: string | null;
  by: string;
  mine: boolean;
  at: string;
}

/** Stock que la dueña envió a una sucursal y espera que alguien de ahí confirme. */
export interface StockDelivery {
  id: string;
  product: string;
  qty: number;
  reason: string | null;
  by: string;
  at: string;
}

export interface Expense {
  id: string;
  branchId: string;
  date: string;
  time: string;
  shiftId: string;
  recordedBy: Recorder;
  recordedById: string | null;
  concept: string;
  category: string;
  /** Lo que cuenta en los totales: 0 si el gasto se anuló. */
  amount: number;
  /** Lo que se anuló (el monto original), o null. */
  voided: number | null;
  /** Salda un pendiente: el día que tocaba pagar (`date` sigue siendo el del turno, para el cuadre). */
  owedOn: string | null;
}

/** Efectivo que se lleva la dueña de la caja de un turno: baja el esperado, pero no es un gasto. */
/** Un movimiento de adelanto de un encargo (order_deposits): + al recibirlo, − al cobrar el pedido o devolverlo. */
export interface Deposit {
  orderId: string | null;
  branchId: string;
  date: string;
  /** Sin turno: lo recibió (o devolvió) la dueña, fuera de la caja. */
  shiftId: string | null;
  kind: "adelanto" | "aplicado" | "devuelto";
  amount: number;
  payment: PaymentMethod;
}

export interface Withdrawal {
  id: string;
  branchId: string;
  date: string;
  time: string;
  shiftId: string;
  recordedBy: Recorder;
  recordedById: string | null;
  note: string | null;
  /** 0 si se anuló. */
  amount: number;
  voided: number | null;
}

export interface DaySummary {
  date: string;
  sales: number;
  expenses: number;
}

/** Aviso de la bandeja. `data` guarda los nombres y montos del momento (ver la migración de notificaciones). */
export type Notification = {
  id: string;
  createdAt: string;
  read: boolean;
  /** Destacado en la Bandeja: no se borra a los 90 días. */
  starred: boolean;
  /** Negocio del aviso, si es uno donde estás (para llevar a él al tocarlo). */
  businessId?: string;
  /** Sucursal del aviso, si la puedes ver (sale de su nombre en `data.branch`). */
  branchId?: string;
} & (
  | {
      kind: "invitation";
      employeeId: string;
      /** La invitación sigue esperando respuesta. */
      pending: boolean;
      data: { business: string; owner: string; branch: string; shift: string | null; jobTitle: string };
    }
  | { kind: "invitation_answer"; data: { person: string; business: string; accepted: boolean } }
  | { kind: "dish_ready"; data: { order_id: string; table: string; qty: number; name: string; branch: string; branch_id: string } }
  | { kind: "void_request"; data: { order_id: string; table: string; qty: number; name: string; reason: string; person: string; branch: string; branch_id: string } }
  | { kind: "table_call"; data: { order_id: string | null; table: string; call: "mesero" | "cuenta"; branch: string; branch_id: string } }
  | { kind: "cash_mismatch"; data: { branch: string; shift: string; date: string; difference: number } }
  | { kind: "shift_closed"; data: { branch: string; shift: string; person: string | null; date: string; difference: number } }
  | { kind: "shift_reminder"; data: { branch: string; shift: string; start: string; minutes: number } }
  | { kind: "shift_late"; data: { branch: string; shift: string; start: string } }
  | { kind: "shift_opened_late" | "shift_opened_early"; data: { branch: string; shift: string; start: string; opened: string; minutes: number; person: string | null } }
  | {
      /** Alguien pide abrir su turno fuera de su horario (horas extra); la dueña acepta o rechaza. */
      kind: "extra_shift_request";
      requestId: string;
      pending: boolean;
      /** Hasta cuándo se responde; después vence (`expired`). */
      expiresAt: string;
      expired: boolean;
      data: { person: string; branch: string; shift: string; start: string; end: string; at: string; reason: string | null };
    }
  | { kind: "extra_shift_answer"; data: { accepted: boolean; person: string; branch: string; shift: string } }
  | { kind: "shift_closing"; data: { branch: string; shift: string; end: string } }
  | { kind: "shift_overdue"; data: { branch: string; shift: string; end: string; person?: string | null } }
  | { kind: "low_stock"; data: { product: string; branch: string; stock: number; minStock: number } }
  /** Alguien del equipo registró un gasto (concept) o un retiro (concept = la nota, si tiene). */
  | { kind: "expense_added" | "cash_withdrawal"; data: { branch: string; person: string | null; concept: string | null; amount: number } }
  | { kind: "shift_change"; data: { person: string; business: string; branch: string; from: string | null; to: string } }
  | { kind: "plan_expiring"; data: { business: string; plan: string; until: string; days: number; trial?: boolean } }
  | { kind: "plan_expired"; data: { business: string; plan: string; trial?: boolean } }
  | { kind: "app_release"; data: { version: string; summary: string; count: number } }
  /** La dueña anuló una venta que registró quien recibe el aviso. */
  | { kind: "sale_voided"; data: { person: string; branch: string; total: number } }
  /** Alguien del equipo propone una categoría de Por pagar (a la dueña) y la respuesta (a quien la propuso). */
  | { kind: "category_request"; data: { person: string; category: string; branch: string | null } }
  | { kind: "category_answer"; data: { category: string; approved: boolean; branch: string | null } }
  /** La dueña quiere cambiar o quitar un gasto fijo (a la gente de la sucursal) y cómo terminó (a la dueña). */
  | { kind: "fixed_change_request"; data: { concept: string; archived: boolean; branch: string } }
  | { kind: "fixed_change_answer"; data: { concept: string; approved: boolean; person: string; branch: string } }
  | {
      kind: "reopen_request";
      requestId: string;
      /** El pedido sigue esperando respuesta de la dueña. */
      pending: boolean;
      data: { person: string; branch: string; shift: string; date: string; reason: string | null };
    }
  | {
      kind: "stock_request";
      requestId: string;
      /** El pedido sigue esperando respuesta de la dueña. */
      pending: boolean;
      data: { person: string; product: string; qty: number; branch: string; reason: string | null };
    }
  | { kind: "stock_answer"; data: { accepted: boolean; person: string; product: string; qty: number; branch: string } }
  | {
      /** La dueña envió stock a la sucursal: alguien que trabaja ahí confirma cuánto llegó. */
      kind: "stock_delivery";
      requestId: string;
      /** El envío sigue esperando que la sucursal lo confirme. */
      pending: boolean;
      data: { person: string; product: string; qty: number; branch: string; reason: string | null };
    }
  | { kind: "stock_received"; data: { person: string; product: string; qty: number; received: number; branch: string; note?: string | null } }
  | {
      /** Una entrada, merma o ajuste de la sucursal; `self`: lo registró quien recibe el aviso. `pending`: envío por confirmar. */
      kind: "stock_move";
      data: { person: string; self: boolean; product: string; kind: "entrada" | "merma" | "ajuste"; qty: number; branch: string; reason: string | null; loss?: LossKind | null; pending: boolean };
    }
  | {
      /** El asistente de WhatsApp pasó una conversación a la dueña. */
      kind: "wa_handoff";
      data: { customer: string; reason: string | null };
    }
  /** Las ideas con IA que pidió quien recibe el aviso ya están listas. */
  | { kind: "ai_ideas_ready"; data: { business: string; count: number } }
  | { kind: "reopen_answer"; data: { accepted: boolean; person: string; branch: string; shift: string; date: string } }
  | { kind: "ownership"; data: { business: string; person: string } }
  | {
      kind: "join_request";
      requestId: string;
      /** El pedido para unirse sigue esperando respuesta de la dueña. */
      pending: boolean;
      data: { person: string; business: string; slug: string; branch: string | null; message: string | null };
    }
  | { kind: "join_answer"; data: { accepted: boolean; business: string; person: string } }
  | {
      /** Copia del pedido en la bandeja de quien lo hizo. */
      kind: "reopen_sent";
      requestId: string;
      pending: boolean;
      data: { person: string; owner: string; branch: string; shift: string; date: string; reason: string | null };
    }
);

export interface ShiftClose {
  shiftId: string;
  /** "pendiente": todavía no se abrió hoy. */
  status: "pendiente" | "en-curso" | "cerrado";
  opening: number;
  // Contado − esperado. Solo existe cuando el turno está cerrado.
  difference?: number;
}

/** Pedido abierto: un carro con nombre que la sucursal cobra después. price solo en productos con precio al vender. */
export interface Order {
  id: string;
  label: string;
  items: { productId: string; qty: number; price?: number }[];
  /** Encargo: teléfono del cliente, para qué día y cómo se entrega (envío, encomienda). */
  phone?: string | null;
  dueOn?: string | null;
  delivery?: string | null;
  /** Adelanto que queda (lo recibido menos lo devuelto): al cobrar, se descuenta de lo que entra a la caja. */
  deposit?: number;
  /** De ese adelanto, lo que recibió la dueña fuera de la caja. */
  ownerDeposit?: number;
}

/** Cobro de un plan (docs/planes-de-suscripcion.md): el monto en Bs queda fijo hasta `expiresAt`. */
export interface PlanCharge {
  id: string;
  plan: "Negocio" | "Pro" | "Sucursales";
  period: "mensual" | "anual";
  extraBranches: number;
  /** US$ (antes de impuestos, si hay). */
  usd: number;
  /** Tipo de cambio usado y su día (el de ese día o, si no se pudo obtener, el último). */
  rate: number;
  rateDate: string;
  taxRate: number;
  amountBs: number;
  method: "qr" | "transferencia" | "tarjeta";
  /** Descuento aplicado: 0,5 = 50%. `usd` ya va con él. */
  discount: number;
  /** De dónde viene el descuento: precio fundador o recomendación de un afiliado (primer cobro). */
  discountReason: "fundador" | "referido" | null;
  /** Anual con precio fundador: cuántos de los 12 meses llevan el descuento. null en mensual o sin descuento. */
  discountMonths: number | null;
  createdAt: string;
  expiresAt: string;
  paidAt: string | null;
  status: "pendiente" | "vencido" | "pagado";
}
