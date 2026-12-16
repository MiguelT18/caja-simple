import { describe, expect, it } from "vitest";
import { pageWidth } from "./page-width";

describe("pageWidth", () => {
  it.each([
    ["/app", "wide"],
    ["/app/", "wide"],
    ["/app/buscar", "wide"],
    ["/app/cuenta", "narrow"],
    ["/app/cuenta/afiliado", "default"],
    ["/app/novedades", "narrow"],
    ["/app/bandeja", "default"],
    ["/app/mi-tienda", "default"],
    ["/app/mi-tienda/configuracion", "narrow"],
    ["/app/mi-tienda/catalogo", "wide"],
    ["/app/mi-tienda/catalogo/nuevo", "default"],
    ["/app/mi-tienda/catalogo/abc-123", "default"],
    ["/app/mi-tienda/sucursales", "wide"],
    ["/app/mi-tienda/plan", "default"],
    ["/app/mi-tienda/cobro/abc", "narrow"],
    ["/app/mi-tienda/sucursales/centro", "default"],
    ["/app/mi-tienda/sucursales/centro/registrar-venta", "full"],
    ["/app/mi-tienda/sucursales/centro/mesas", "full"],
    ["/app/mi-tienda/sucursales/centro/mesas/configurar", "narrow"],
    ["/app/mi-tienda/sucursales/centro/mesas/abc", "default"],
    ["/app/mi-tienda/sucursales/centro/inventario", "wide"],
    ["/app/mi-tienda/sucursales/centro/equipo", "narrow"],
    ["/app/mi-tienda/sucursales/centro/ventas", "default"],
  ])("%s → %s", (path, width) => {
    expect(pageWidth(path)).toBe(width);
  });
});
