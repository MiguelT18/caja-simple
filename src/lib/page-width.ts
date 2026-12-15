// Ancho máximo del contenido de cada página de /app (ver DESIGN.md › Ancho de las páginas). Lo usan Layout.astro, en el
// servidor, y el esqueleto de navegación, en el navegador: así el esqueleto llega con el ancho de la página que viene.

/** narrow: formularios y listas · default: resúmenes y datos · wide: galerías de tarjetas · full: superficies de trabajo. */
export type PageWidth = "narrow" | "default" | "wide" | "full";

// Páginas de /app que no son un negocio (/app/<página>).
const APP: Record<string, PageWidth> = { cuenta: "narrow", novedades: "narrow", ayuda: "narrow", bandeja: "default", buscar: "wide" };

// Secciones del negocio (/app/<negocio>/<sección>).
const BUSINESS: Record<string, PageWidth> = {
  configuracion: "narrow",
  cobro: "narrow",
  catalogo: "wide",
  promociones: "wide",
  sucursales: "wide",
};

// Secciones de una sucursal (/app/<negocio>/sucursales/<sucursal>/<sección>).
const BRANCH: Record<string, PageWidth> = {
  "registrar-venta": "full",
  mesas: "full",
  inventario: "wide",
  equipo: "narrow",
  hoy: "narrow",
  pedidos: "narrow",
};

export function pageWidth(pathname: string): PageWidth {
  const parts = pathname.replace(/\/+$/, "").split("/").filter(Boolean);
  if (parts[0] !== "app") return "default";
  const [, first, second, , section, sub] = parts;
  // /app: Tus negocios.
  if (!first) return "wide";
  if (first in APP) return second === "afiliado" ? "default" : APP[first];
  // Dentro de una sucursal.
  if (second === "sucursales" && parts[3]) {
    if (section === "mesas") return sub === "configurar" ? "narrow" : sub ? "default" : "full";
    return (section && BRANCH[section]) || "default";
  }
  // El editor de un producto es un formulario con su vista previa: no una galería.
  if (second === "catalogo" && parts[3]) return "default";
  return (second && BUSINESS[second]) || "default";
}
