import { describe, expect, it } from "vitest";
import { peakHour, trend, weekdayRange } from "./insights";
import { statsRange } from "./stats";

describe("cuentas", () => {
  it("hora pico y su parte", () => expect(peakHour([{ hour: 9, revenue: 1 }, { hour: 18, revenue: 3 }])).toEqual({ hour: 18, share: 0.75 }));
  it("sin un segundo día no compara", () => expect(weekdayRange([{ dow: 1, revenue: 5, days: 1 }])).toBeNull());
  it("tendencia sin anterior es null", () => {
    expect(trend(10, null)).toBeNull();
    expect(trend(10, 0)).toBeNull();
    expect(trend(110, 100)).toBe(10);
  });
});

describe("statsRange", () => {
  it("30 días con el anterior del mismo largo", () => {
    expect(statsRange("30", "2026-11-08", null)).toMatchObject({ from: "2026-10-10", to: "2026-11-08", prev: { from: "2026-09-10", to: "2026-10-09" } });
  });
  it("«Todo» no tiene anterior", () => expect(statsRange("todo", "2026-11-08", null).prev).toBeUndefined());
  it("este año desde el 1 de enero", () => expect(statsRange("anio", "2026-11-08", null).from).toBe("2026-01-01"));
  it("Gratis: lo que el plan no ofrece cae en 30 días, y sin anterior fuera del historial", () => {
    expect(statsRange("todo", "2026-11-08", 60).period).toBe("30");
    expect(statsRange("30", "2026-11-08", 60).prev).toBeDefined();
    const sixty = statsRange("60", "2026-11-08", 60);
    expect(sixty.from).toBe("2026-09-10");
    expect(sixty.prev).toBeUndefined();
  });
});
