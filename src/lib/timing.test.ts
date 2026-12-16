import { describe, expect, it } from "vitest";
import { currentTiming, serverTiming, spanOf, timed, withTiming } from "./timing";

describe("timing", () => {
  it("clasifica cada llamada por su destino", () => {
    expect(spanOf("https://x.supabase.co/rest/v1/sales?select=*")).toBe("db");
    expect(spanOf("https://x.supabase.co/auth/v1/user")).toBe("auth-api");
    expect(spanOf("https://x.supabase.co/storage/v1/object/sign/fotos")).toBe("storage");
    expect(spanOf("https://us1-x.upstash.io/mget")).toBe("redis");
    expect(spanOf("https://api.example.com/")).toBe("ext");
  });

  it("suma por tramo solo dentro de la petición medida", async () => {
    const t = await withTiming(async () => {
      await timed("session", async () => {});
      await Promise.all([timed("db", async () => {}), timed("db", async () => {})]);
      return currentTiming()!;
    });
    expect(t.session.n).toBe(1);
    expect(t.db.n).toBe(2);
    expect(currentTiming()).toBeUndefined();
    expect(serverTiming(t, 12.34)).toMatch(/db;dur=[\d.]+;desc="2 llamadas".*total;dur=12\.3$/);
  });
});
