// planLimits solo muestra los límites: la base los aplica. Este test avisa si dejan de coincidir.
import { readdirSync, readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { bsTotal, daysLeft, discounted, extraPrice, founderMonthsLeft, paidUntil, priceOf, effectivePlan, planLimits, planUsd, TRIAL_DAYS, untilLabel, usdFor, referralOffer, bonusStages } from "./plans";

const dir = new URL("../../supabase/migrations/", import.meta.url);
const files = readdirSync(dir).filter((f) => f.endsWith(".sql")).sort();
/** El cuerpo vigente de una función: el de la última migración que la define. */
function latest(fn: string) {
  for (const f of [...files].reverse()) {
    const sql = readFileSync(new URL(f, dir), "utf8");
    const start = sql.search(new RegExp(`create (or replace )?function ${fn.replace(".", "\\.")}\\(`));
    if (start >= 0) return sql.slice(start, sql.indexOf("$$;", start));
  }
  throw new Error(`No encontré ${fn}`);
}

describe("planLimits coincide con la base", () => {
  it("historial de Gratis", () => {
    const days = Number(latest("private.history_start").match(/'Gratis' then private\.today\(\) - (\d+)/)?.[1]);
    expect(days).toBe(planLimits.Gratis.historyDays);
    expect(planLimits.Negocio.historyDays).toBeNull();
    expect(planLimits.Pro.historyDays).toBeNull();
  });
  it("solo Libreta tiene 1 sucursal; en los pagos, cada una más se cobra como extra", () => {
    expect(latest("private.check_branch_limit")).toMatch(/v_plan = 'Gratis' and exists/);
    expect(planLimits.Gratis.branches).toBe(1);
    expect(planLimits.Negocio.branches).toBeNull();
    expect(planLimits.Pro.branches).toBeNull();
  });
  it("tope de productos y combos en Libreta; el stock, en todos", () => {
    const max = Number(latest("private.check_product_limit").match(/>= (\d+) then/)?.[1]);
    expect(max).toBe(planLimits.Gratis.products);
    expect(planLimits.Negocio.products).toBeNull();
    expect(latest("private.take_stock")).not.toMatch(/'Gratis'/);
    expect(latest("private.check_product_component")).toMatch(/= 'Gratis' then\s+raise exception 'Los combos/);
    expect([planLimits.Gratis.stock, planLimits.Gratis.bulk]).toEqual([true, false]);
    expect([planLimits.Negocio.stock, planLimits.Negocio.bulk]).toEqual([true, true]);
  });
  it("equipo: Libreta 0, Caja 3, Caja Fuerte sin tope", () => {
    expect(latest("private.employee_cap")).toMatch(/when 'Gratis' then 0 when 'Pro' then null else 3/);
    expect([planLimits.Gratis.employees, planLimits.Negocio.employees, planLimits.Pro.employees]).toEqual([0, 3, null]);
  });
  it("meseros aparte: Libreta 0, Caja 5, Caja Fuerte sin tope", () => {
    expect(latest("private.waiter_cap")).toMatch(/when 'Gratis' then 0 when 'Pro' then null else 5/);
    expect([planLimits.Gratis.waiters, planLimits.Negocio.waiters, planLimits.Pro.waiters]).toEqual([0, 5, null]);
  });
  it("ideas con IA solo en Caja Fuerte", () => {
    expect(latest("public.ai_ideas_quota")).toMatch(/effective_plan\(p_business\) <> 'Pro'/);
    expect([planLimits.Gratis.ai, planLimits.Negocio.ai, planLimits.Pro.ai]).toEqual([false, false, true]);
  });
  it("promociones solo en los planes pagos", () => {
    expect(latest("private.check_promotion_plan")).toMatch(/= 'Gratis' then\s+raise exception 'Las promociones/);
    expect(latest("private.promo_discount")).toMatch(/effective_plan\(p_business\) <> 'Gratis'/);
    expect([planLimits.Gratis.promotions, planLimits.Negocio.promotions, planLimits.Pro.promotions]).toEqual([false, true, true]);
  });
  it("la prueba dura TRIAL_DAYS (hoy + días − 1, como plan_until; el referido, referral_trial_days)", () => {
    const days = Number(latest("public.trial_offer").match(/else (\d+)::smallint/)?.[1]);
    expect(days).toBe(TRIAL_DAYS);
  });
  it("el aviso de cada cierre va en todos los planes", () => {
    expect(latest("private.on_shift_closed_notify")).not.toMatch(/'Gratis'/);
  });
});

describe("effectivePlan", () => {
  it("un plan vencido cuenta como Gratis; el último día todavía vale", () => {
    expect(effectivePlan("Negocio", "2026-11-07", "2026-11-08")).toBe("Gratis");
    expect(effectivePlan("Negocio", "2026-11-08", "2026-11-08")).toBe("Negocio");
    expect(effectivePlan("Pro", null, "2026-11-08")).toBe("Pro");
  });
});

describe("untilLabel", () => {
  it("la prueba cuenta los días que quedan, con hoy incluido", () => {
    expect(daysLeft("2026-12-07", "2026-11-08")).toBe(TRIAL_DAYS);
    expect(untilLabel({ planUntil: "2026-11-19", trial: true }, "2026-11-08")).toBe("prueba gratis, quedan 12 días");
    expect(untilLabel({ planUntil: "2026-11-08", trial: true }, "2026-11-08")).toBe("prueba gratis, último día");
    expect(untilLabel({}, "2026-11-08")).toBeNull();
  });
});

describe("precio en bolivianos sin NIT (tasa 0): US$ × TC, redondeado", () => {
  it("la cuenta que hace el cliente cuadra", () => {
    expect(bsTotal(15, 11.78, 0)).toBe(177); // 176,70
    expect(bsTotal(usdFor("Negocio", "mensual", 2), 11.78, 0)).toBe(389); // 33 × 11,78 = 388,74
    expect(bsTotal(150, 11.78, 0)).toBe(1767);
  });
  it("el precio no habla de impuestos con tasa 0, y sí con tasa", () => {
    const quote = { rate: 11.7, rateDate: "2026-11-12", tax: 0 };
    expect(priceOf("Negocio", "mensual", quote)).toEqual({ usd: "US$ 15", detail: "al mes", today: "hoy Bs 176" });
    expect(priceOf("Pro", "anual", quote)).toEqual({ usd: "US$ 290", detail: "al año", today: "hoy Bs 3.393" });
    expect(extraPrice("mensual", quote)).toEqual({ usd: "US$ 9", detail: "al mes", today: "hoy Bs 105" });
    expect(priceOf("Negocio", "mensual", { ...quote, tax: 0.16 }).detail).toBe("+ impuestos al mes");
    expect(priceOf("Negocio", "mensual", null).detail).toBe("al mes");
  });
  it("la base guarda tasa 0 hasta tener NIT", () => {
    const sql = files.map((f) => readFileSync(new URL(f, dir), "utf8")).join("\n");
    expect([...sql.matchAll(/update public\.billing_settings set tax_rate = ([\d.]+)/g)].at(-1)?.[1]).toBe("0");
  });
});

describe("precio en bolivianos con 5 % de impuesto (IDEAS.md: TC 11,78)", () => {
  const bs = (usd: number) => bsTotal(usd, 11.78, 0.05);
  it("Caja, Caja Fuerte y la sucursal extra", () => {
    expect(bs(usdFor("Negocio", "mensual"))).toBe(186);
    expect(bs(usdFor("Pro", "mensual"))).toBe(360);
    expect(bs(planUsd.extraBranch.mensual)).toBe(112);
  });
  it("Libreta no cuesta; las sucursales extra se cobran en los dos planes pagos", () => {
    expect(usdFor("Gratis", "mensual", 3)).toBe(0);
    expect(usdFor("Negocio", "mensual", 2)).toBe(33);
    expect(usdFor("Pro", "anual", 1)).toBe(380);
  });
});

describe("planUsd coincide con la base", () => {
  // private.plan_usd, rehecha a partir de su SQL: los 3 planes, mensual y anual, con 0, 1 y 3 sucursales extra.
  const body = latest("private.plan_usd");
  const db = (plan: "Negocio" | "Pro", period: "mensual" | "anual", extra: number) => {
    const m = body.match(new RegExp(`when '${plan}' then case p_period when 'mensual' then ([\\d.]+) \\+ ([\\d.]+) \\* p_extra else ([\\d.]+) \\+ ([\\d.]+) \\* p_extra`));
    const [mb, me, ab, ae] = m!.slice(1).map(Number);
    return period === "mensual" ? mb + me * extra : ab + ae * extra;
  };
  it("private.plan_usd", () => {
    for (const plan of ["Negocio", "Pro"] as const)
      for (const period of ["mensual", "anual"] as const) for (const extra of [0, 1, 3]) expect(usdFor(plan, period, extra)).toBe(db(plan, period, extra));
    expect(body).not.toMatch(/'Gratis'/);
  });
  it("private.bs_total", () => {
    expect(latest("private.bs_total")).toMatch(/round\(p_usd \* p_rate \/ \(1 - p_tax\)\)/);
  });
});

describe("precio fundador", () => {
  it("30 %: redondeo a centavos y Bs como IDEAS.md (TC 11,78 y 5 %)", () => {
    expect(discounted(15, 0.3)).toBe(10.5);
    expect(discounted(5.5, 0.5)).toBe(2.75);
    expect(bsTotal(discounted(usdFor("Negocio", "mensual"), 0.3), 11.78, 0.05)).toBe(130);
    expect(bsTotal(discounted(usdFor("Pro", "mensual"), 0.3), 11.78, 0.05)).toBe(252);
    expect(discounted(15, 0)).toBe(15);
  });
  it("anual: el descuento solo cubre los meses de fundador que quedan", () => {
    expect(discounted(55, 0.5)).toBe(27.5); // 12 meses
    expect(discounted(55, 0.5, 2)).toBe(50.42); // 55 × (1 − 0,5 × 2/12)
    expect(discounted(55, 0.5, 1)).toBe(52.71);
  });
  it("meses de fundador que quedan (los empezados cuentan enteros, hasta 12)", () => {
    // Fundador desde el 2026-01-12: su último día es el 2027-01-11.
    expect(founderMonthsLeft("2027-01-11", "2026-12-12")).toBe(1);
    expect(founderMonthsLeft("2027-01-11", "2026-12-20")).toBe(1);
    expect(founderMonthsLeft("2027-01-11", "2026-11-20")).toBe(2);
    expect(founderMonthsLeft("2027-01-11", "2026-01-12")).toBe(12);
    expect(founderMonthsLeft("2027-01-11", "2027-01-11")).toBe(1);
    expect(founderMonthsLeft("2027-01-11", "2027-01-12")).toBe(0);
  });
  it("la base aplica el mismo redondeo y prorrateo", () => {
    expect(latest("private.create_plan_charge")).toMatch(
      /round\(private\.plan_usd\(v_plan, p_period, v_extra\) \* \(1 - v_discount \* coalesce\(v_months, 12\) \/ 12\.0\), 2\)/,
    );
  });
});

// Ver docs/planes-de-suscripcion.md › Límites en la app: ninguna función de pago queda abierta a Gratis.
describe("las funciones de pago miran el plan que vale hoy", () => {
  const sources = files.map((f) => readFileSync(new URL(f, dir), "utf8"));
  const defined = new Map<string, string>();
  for (const sql of sources)
    for (const m of sql.matchAll(/create (?:or replace )?function ([\w.]+)\(/g)) defined.set(m[1], sql.slice(m.index, sql.indexOf("$$;", m.index)));

  it("todo chequeo de plan usa private.effective_plan (un plan vencido sigue diciendo «Negocio» hasta plan_daily)", () => {
    // Las que cobran, vencen o dan la prueba miran el plan guardado a propósito. check_free_business ya no existe.
    const billing = ["private.effective_plan", "private.plan_daily", "private.plan_usd", "private.create_plan_charge", "public.create_plan_charge", "private.start_trial", "public.start_trial", "private.check_free_business"];
    const raw = [...defined]
      .filter(([fn, body]) => !billing.includes(fn) && /'(Gratis|Negocio|Sucursales)'/.test(body) && !/private\.effective_plan\(/.test(body))
      .map(([fn]) => fn);
    expect(raw).toEqual([]);
  });

  it("nadie escribe el plan, su vencimiento, la prueba ni el cupo de fundador al crear un negocio", () => {
    const grants = sources.flatMap((sql) => [...sql.matchAll(/grant insert \(([^)]*)\) on public\.businesses/g)].map((m) => m[1]));
    for (const col of ["plan", "plan_until", "trial", "founder_since", "owner_id"]) expect(grants.at(-1)!.split(",").map((c) => c.trim())).not.toContain(col);
  });

  it("la prueba es una por persona", () => {
    expect(latest("public.start_trial")).toMatch(/insert into private\.trials/);
    expect(latest("public.trial_offer")).toMatch(/not exists \(select 1 from private\.trials/);
  });

  it("la prueba no empieza sola al crear un negocio: la activa la dueña (start_trial)", () => {
    const all = sources.join("\n");
    expect(all.lastIndexOf("drop trigger businesses_start_trial")).toBeGreaterThan(all.lastIndexOf("create trigger businesses_start_trial"));
  });
});

describe("referralOffer", () => {
  const perks = { freeMonths: 1, trialDays: 30 };
  it("con el programa fundador: precio fundador asegurado", () => {
    expect(referralOffer({ discount: 0.3, months: 12 }, perks)).toBe("precio fundador (30% de descuento el primer año) y la app configurada");
  });
  it("sin el programa: un mes gratis en el segundo pago", () => {
    expect(referralOffer(null, perks)).toBe("un mes gratis en tu segundo pago y la app configurada");
    expect(referralOffer(null, { freeMonths: 0, trialDays: 30 })).toBe("la app configurada");
  });
  it("la prueba solo se anuncia si es más larga que la de todos", () => {
    expect(referralOffer(null, { freeMonths: 0, trialDays: 45 })).toBe("45 días de prueba y la app configurada");
  });
});

describe("bonusStages, como activate_plan_charge", () => {
  const stages = [
    { stage: 1, months: 1, share: 0.24 },
    { stage: 2, months: 2, share: 0.36 },
    { stage: 3, months: 4, share: 0.4 },
  ];
  it("los cuatro casos de IDEAS.md suman el total exacto", () => {
    const amounts = (total: number) => bonusStages(total, stages).map((s) => s.amount);
    expect(amounts(250)).toEqual([60, 90, 100]);
    expect(amounts(180)).toEqual([43, 65, 72]);
    expect(amounts(450)).toEqual([108, 162, 180]);
    expect(amounts(324)).toEqual([78, 117, 129]);
  });
});

describe("paidUntil, como activate_plan_charge", () => {
  const today = "2026-11-27";
  it("el mismo plan vigente se renueva desde el día siguiente al vencimiento", () => {
    expect(paidUntil({ plan: "Negocio", planUntil: "2026-12-10" }, "Negocio", "mensual", today)).toEqual({ renews: true, until: "2027-01-10" });
    expect(paidUntil({ plan: "Negocio", planUntil: "2026-12-10" }, "Negocio", "anual", today)).toEqual({ renews: true, until: "2027-12-10" });
  });
  it("otro plan, o uno vencido, empieza hoy", () => {
    expect(paidUntil({ plan: "Negocio", planUntil: "2026-12-10" }, "Pro", "mensual", today)).toEqual({ renews: false, until: "2026-12-26" });
    expect(paidUntil({ plan: "Gratis" }, "Negocio", "mensual", today)).toEqual({ renews: false, until: "2026-12-26" });
  });
  it("fin de mes como Postgres (31 → 30 o 28) y los meses gratis al final", () => {
    expect(paidUntil({ plan: "Gratis" }, "Negocio", "mensual", "2027-01-31")).toEqual({ renews: false, until: "2027-02-27" });
    expect(paidUntil({ plan: "Gratis" }, "Negocio", "mensual", today, 1)).toEqual({ renews: false, until: "2027-01-26" });
  });
});
