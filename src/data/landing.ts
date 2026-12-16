// Contenido de la landing (/): rubros y funciones. Solo lo que la app ya hace; cada línea tiene su fuente en
// src/content/novedades/, src/data/plans.ts, src/data/kinds.ts o PRODUCT.md. Lo que es de un plan pago lleva `plan`, y
// lo que todavía no existe (plans.ts › soon()), `soon`. No se escriben precios aquí: salen de plans.ts.
import {
  ChartColumn,
  ClipboardList,
  FileText,
  Inbox,
  MessageCircle,
  QrCode,
  Receipt,
  ShieldCheck,
  Shirt,
  Sparkles,
  Store,
  Tag,
  Undo2,
  UtensilsCrossed,
  WifiOff,
} from "@lucide/astro";
import { planLabel, type PlanName } from "./plans";

type Icon = typeof Store;

/** Etiqueta del plan desde el que está la función (el nombre que ve la persona). */
export const planChip = (plan: Exclude<PlanName, "Gratis">) => planLabel[plan];

export interface KindPanel {
  key: "tienda" | "ropa" | "restaurante";
  /** Igual que src/data/kinds.ts. */
  label: string;
  /** Para la pestaña en el celular, donde van las tres en una fila. */
  short: string;
  icon: Icon;
  title: string;
  points: { text: string; plan?: Exclude<PlanName, "Gratis"> }[];
}

// Rubros (kinds.ts). Notas: 0.1.2 (stock), 1.2.0 (restaurantes); precio al vender y venta sin stock valen en todos.
export const kindPanels: KindPanel[] = [
  {
    key: "tienda",
    label: "Tienda o almacén",
    short: "Tienda",
    icon: Store,
    title: "Tu stock, al día en cada sucursal",
    points: [
      { text: "Productos con precio y stock en cada sucursal." },
      { text: "Te avisa cuando un producto se está acabando." },
      { text: "Importa tu catálogo desde Excel y arma combos.", plan: "Negocio" },
      { text: "Precio al vender para lo que no tiene precio fijo." },
    ],
  },
  {
    key: "ropa",
    label: "Ropa americana",
    short: "Ropa",
    icon: Shirt,
    title: "Cada prenda, a su precio",
    points: [
      { text: "Empiezas con tipos de prenda listos: Polera, Pantalón, Chamarra." },
      { text: "Escribes el precio al vender, sin cargar cada prenda antes." },
      { text: "Prendas por tipo, sin contar stock pieza por pieza." },
      { text: "Cuadras la caja del día igual que cualquier negocio." },
    ],
  },
  {
    key: "restaurante",
    label: "Restaurante",
    short: "Restaurante",
    icon: UtensilsCrossed,
    title: "Mesas, pedidos y cocina, conectados",
    points: [
      { text: "La cuenta de cada mesa, y también para llevar o la barra." },
      { text: "Anotas el pedido en el celular y llega a la cocina." },
      { text: "Pantalla de cocina en una tablet, en letra grande." },
      { text: "Precuenta, pago combinado y anulaciones con motivo." },
      { text: "Meseros que atienden mesas sin ver el dinero de la caja.", plan: "Negocio" },
    ],
  },
];

export interface Feature {
  icon: Icon;
  title: string;
  text: string;
  plan?: Exclude<PlanName, "Gratis">;
  soon?: boolean;
}

// Funciones, por lo que resuelven. Notas: 0.1.0 y 0.3.0 (Por pagar), 0.2.0 (pedidos), 0.4.0 (anular), 0.5.0 (IA),
// 0.6.0 (sin internet), 0.7.0 (Bandeja), 0.8.0 (facturación); plans.ts (promociones, reportes, IA, WhatsApp).
export const featureGroups: { title: string; items: Feature[] }[] = [
  {
    title: "Vender y cobrar",
    items: [
      {
        icon: QrCode,
        title: "Efectivo, QR o transferencia",
        text: "Cada venta guarda cómo se cobró, y el cuadre cuenta solo el efectivo.",
      },
      {
        icon: ClipboardList,
        title: "Pedidos con adelanto",
        text: "Guardas el encargo con nombre, fecha y adelanto. Al entregarlo, cobras solo lo que falta.",
      },
      {
        icon: Tag,
        title: "Promociones",
        text: "Descuentos, 2x1 o precios por fecha o día, que se aplican solos al vender.",
        plan: "Negocio",
      },
      {
        icon: WifiOff,
        title: "Vende sin internet",
        text: "La venta queda en el celular y se envía sola cuando vuelve la conexión.",
      },
    ],
  },
  {
    title: "Controlar la caja",
    items: [
      {
        icon: Receipt,
        title: "Gastos y Por pagar",
        text: "Anotas cada salida de dinero y lo que quedó pendiente, con su vencimiento.",
      },
      {
        icon: Undo2,
        title: "Anular una venta",
        text: "Mientras el turno siga abierto: el stock vuelve y quien la registró recibe un aviso.",
      },
      {
        icon: FileText,
        title: "Datos para facturar",
        text: "Anotas quién pide factura y copias sus datos en el Portal del SIN. Caja Simple no emite facturas.",
      },
      {
        icon: ChartColumn,
        title: "Reportes",
        text: "Ventas y gastos por día, semana y mes. Los exportas a Excel o PDF.",
        plan: "Negocio",
      },
    ],
  },
  {
    title: "Crecer",
    items: [
      {
        icon: Sparkles,
        title: "Ideas con IA",
        text: "Revisa qué se vende y qué se compra junto, y te propone qué hacer, con sus cifras.",
        plan: "Pro",
      },
      {
        icon: MessageCircle,
        title: "Asistente de WhatsApp",
        text: "Responde a tus clientes en el WhatsApp de tu negocio, con tus datos reales.",
        plan: "Pro",
        soon: true,
      },
      {
        icon: Inbox,
        title: "Bandeja de avisos",
        text: "Tus avisos de los últimos 90 días, con categorías, búsqueda y destacados.",
      },
      {
        icon: ShieldCheck,
        title: "Tus datos, protegidos",
        text: "Verificación en dos pasos si la quieres, y descargas toda tu información.",
      },
    ],
  },
];
