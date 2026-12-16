import { describe, expect, it } from "vitest";
import { itemState, prepByStation, tabDiscount, toTab, voidsBy, type Void } from "./tables";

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

describe("reportes del salón", () => {
  const anulado = (reason: string | null, person: string, qty: number, amount: number) => ({ reason, person, qty, amount }) as Void;

  it("junta las anulaciones por motivo y por persona, de mayor a menor monto", () => {
    const voids = [anulado("Se equivocó", "Ana", 1, 35), anulado(null, "Luis", 1, 10), anulado("Se equivocó", "Luis", 2, 110)];
    expect(voidsBy(voids, "reason")).toEqual([{ name: "Se equivocó", qty: 3, amount: 145 }, { name: "Sin motivo", qty: 1, amount: 10 }]);
    expect(voidsBy(voids, "person")).toEqual([{ name: "Luis", qty: 3, amount: 120 }, { name: "Ana", qty: 1, amount: 35 }]);
  });

  it("el promedio de una estación pesa cada hora según sus platos", () => {
    const prep = [{ station: "Parrilla", hour: 12, minutes: 10, dishes: 3 }, { station: "Parrilla", hour: 20, minutes: 30, dishes: 1 }];
    expect(prepByStation(prep)).toEqual([{ station: "Parrilla", dishes: 4, minutes: 15 }]);
  });
});
