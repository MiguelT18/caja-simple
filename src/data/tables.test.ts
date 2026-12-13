import { describe, expect, it } from "vitest";
import { itemState, tabDiscount, toTab } from "./tables";

describe("itemState", () => {
  const item = (tasks: string[], extra: Partial<Parameters<typeof itemState>[0]> = {}) => itemState({ voidedAt: null, deliveredAt: null, tasks, ...extra });

  it("sigue a la cocina: un combo está listo cuando lo están todas sus estaciones", () => {
    expect(item(["pendiente", "pendiente"])).toBe("pendiente");
    expect(item(["listo", "pendiente"])).toBe("preparando");
    expect(item(["listo", "listo"])).toBe("listo");
  });
  it("anulado y entregado mandan sobre la cocina", () => {
    expect(item(["listo"], { deliveredAt: "2026-12-13" })).toBe("entregado");
    expect(item(["listo"], { deliveredAt: "2026-12-13", voidedAt: "2026-12-13" })).toBe("anulado");
  });
});

describe("toTab", () => {
  const line = (name: string, qty: number, price: number, voided = false) => ({
    id: name, product_id: name, name, qty, unit_price: price, note: null, delivered_at: null, voided_at: voided ? "2026-12-13" : null,
    void_requested_at: null, void_reason: null, order_tickets: null, order_tasks: [{ status: "listo" }],
  });

  it("el total y lo listo no cuentan lo anulado", () => {
    const tab = toTab({
      id: "o", label: "Mesa 1", status: "abierta", table_id: "t", waiter_id: null, created_at: "2026-12-13", claims_paid_at: null,
      order_tables: [], order_items: [line("Pacú", 2, 55), line("Mote", 1, 8.1), line("Pollo", 3, 35, true)],
    });
    expect([tab.total, tab.ready]).toEqual([118.1, 3]);
  });
});

describe("tabDiscount", () => {
  const item = (price: number, qty: number, state = "entregado") => ({ productId: "p", price, qty, state }) as Parameters<typeof tabDiscount>[0][number];
  const promos = { p: [{ kind: "bundle" as const, percent: null, price: null, buy: 3, pay: 2, branchIds: null, weekdays: null, startsOn: null, endsOn: null, active: true }] };

  it("junta las comandas del mismo plato, como al cobrar, y salta lo anulado", () => {
    expect(tabDiscount([item(10, 2), item(10, 1), item(10, 3, "anulado")], promos)).toBe(10);
  });
});
