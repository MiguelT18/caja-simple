// Preguntas frecuentes de la landing. Las usan Faq.astro (con <details>) y el JSON-LD FAQPage de index.astro, así lo
// que leen los buscadores es lo mismo que se ve. Solo lo que la app ya hace: cada respuesta sale de PRODUCT.md,
// src/data/plans.ts o una nota de src/content/novedades/. Los precios salen de plans.ts, nunca escritos a mano.
import { planLabel, planUsd, usdLabel } from "./plans";

export interface Faq {
  q: string;
  a: string;
}

const extra = usdLabel(planUsd.extraBranch.mensual);

export const faqs: Faq[] = [
  {
    q: "¿Necesito una caja registradora o una impresora?",
    a: "No. Caja Simple funciona en el navegador del celular o de la computadora que ya tienes en el local, y se instala como una app sin pasar por la tienda.",
  },
  {
    q: "¿Sirve para mi rubro?",
    a: "Sirve para tiendas o almacenes, ropa americana y restaurantes. En ropa americana escribes el precio al vender; en un restaurante el catálogo se llama «Menú» y tienes mesas, pedidos desde el celular y pantalla de cocina.",
  },
  {
    q: "¿Mi equipo tiene que pagar?",
    a: `Nunca. El plan es del negocio y lo paga quien lo administra. Quien trabaja en tu local entra con su propia cuenta y no paga nada. Para sumar a tu equipo, el negocio necesita el plan ${planLabel.Negocio} (hasta 3 personas) o ${planLabel.Pro} (sin límite).`,
  },
  {
    q: `¿Qué incluye el plan ${planLabel.Gratis} y hasta cuándo dura?`,
    a: `No vence. Es para quien atiende solo su negocio: un local, hasta 150 productos con su stock, ventas, gastos y cierre del día, con 90 días de historial. Cuando sumes a alguien a tu equipo, pasa al plan ${planLabel.Negocio}; puedes probarlo 30 días gratis.`,
  },
  {
    q: "¿Cuánto cuesta tener más de una sucursal?",
    a: `La primera sucursal va incluida en tu plan. En ${planLabel.Negocio} y ${planLabel.Pro}, cada sucursal adicional cuesta ${extra} al mes, y todas se ven desde el mismo resumen.`,
  },
  {
    q: "¿Caja Simple emite facturas?",
    a: "No. Al vender marcas «Pide factura» y anotas el NIT o CI y el nombre del cliente. Después, en Ventas, tienes los datos listos para copiar en el Portal Web del SIN, que es gratis.",
  },
  {
    q: "¿Qué pasa si se corta el internet en el local?",
    a: "Puedes seguir vendiendo: las ventas quedan guardadas en el celular y se envían solas cuando vuelve la conexión.",
  },
  {
    q: "¿Qué hace la IA?",
    a: `Revisa qué se vende cada día, qué se compra junto y los gastos de cada sucursal, y te propone de 3 a 5 ideas con las cifras que encontró, como un combo o una promoción. Usa solo tus datos. Es parte del plan ${planLabel.Pro}, con 3 consultas al día.`,
  },
  {
    q: "¿Cómo pago el plan?",
    a: "Por QR bancario, desde la app de cualquier banco. El precio está en dólares y se cobra en bolivianos al tipo de cambio del día. El plan se activa cuando confirmamos el pago.",
  },
  {
    q: "¿Puedo tener mi negocio y además trabajar en uno ajeno?",
    a: "Sí, con la misma cuenta. Cada negocio aparece con tu papel en él: «Tu negocio» o «Trabajas aquí».",
  },
  {
    q: "¿Mis datos están seguros?",
    a: "Puedes activar la verificación en dos pasos, y desde Tu cuenta descargas toda tu información cuando quieras. Cada persona ve solo lo que le toca: tu equipo, solo su sucursal.",
  },
];
