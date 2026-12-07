import { describe, expect, it } from "vitest";
import { Constants } from "./database.types";
import { CATEGORIES, categoryOf, kindsOf, searchPattern } from "./notifications";

describe("categorías de avisos", () => {
  it("cada tipo de aviso de la base está en una sola categoría", () => {
    const all = CATEGORIES.flatMap((c) => kindsOf(c.id));
    expect(new Set(all).size).toBe(all.length);
    expect([...all].sort()).toEqual([...Constants.public.Enums.notification_kind].sort());
  });

  it("categoryOf devuelve la categoría del tipo", () => {
    expect(categoryOf("low_stock")).toBe("inventario");
    expect(categoryOf("wa_handoff")).toBe("asistente");
    expect(categoryOf("app_release")).toBe("plan");
  });
});

describe("searchPattern", () => {
  it("busca sin mayúsculas ni tildes y escapa los comodines", () => {
    expect(searchPattern(" Núñez ")).toBe("%nunez%");
    expect(searchPattern("50%_x")).toBe("%50\\%\\_x%");
    expect(searchPattern("  ")).toBeUndefined();
  });
});
