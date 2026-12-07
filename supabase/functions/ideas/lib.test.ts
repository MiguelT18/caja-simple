import { assertEquals } from "jsr:@std/assert@1";
import { bs, checkIdeas, Refs, runTool, stepLabel, type ToolContext } from "./lib.ts";

const queries: { fn: string; args: unknown }[] = [];
const ctx: ToolContext = {
  business: { name: "Tienda", kind: "almacen" },
  branches: [
    { id: "b1", name: "Centro" },
    { id: "b2", name: "Norte" },
  ],
  stats: {
    branches: [{ id: "b1", revenue: 300, sales: 10 }],
    expenses: [{ id: "b1", amount: 120.5, count: 3 }, { id: "b2", amount: 40, count: 1 }],
    expense_categories: [{ id: "b1", category: "Insumos", amount: 100 }],
    products: [{ id: "p1", name: "Pan", qty: 30, revenue: 150 }],
    quiet: [{ id: "p2", name: "Yogur", stock: 8, last_sale: null }],
  },
  previousTotal: 400,
  period: { label: "últimos 30 días", days: 30 },
  promotions: [],
  query: (fn, args) => {
    queries.push({ fn, args });
    if (fn === "ai_pairs") return Promise.resolve([{ aId: "p1", a: "Pan", bId: "p3", b: "Leche", times: 4 }]);
    if (fn === "ai_product_weekdays") return Promise.resolve([{ dow: 6, days: 2, products: [{ id: "p1", name: "Pan", qty: 9, revenue: 45 }] }]);
    return Promise.resolve([]);
  },
};
const fresh = () => new Refs([{ id: "b1", name: "Centro" }, { id: "b2", name: "Norte" }]);

Deno.test("resumen_del_negocio junta ventas y gastos por sucursal", async () => {
  const { result } = await runTool("resumen_del_negocio", "{}", ctx, fresh());
  const r = result as { sucursales: unknown[]; periodoAnterior: unknown };
  assertEquals(r.sucursales[0], {
    ref: "s1",
    nombre: "Centro",
    ventas: "Bs 300,00",
    numeroDeVentas: 10,
    ventaPromedio: "Bs 30,00",
    gastos: "Bs 120,50",
    saldo: "Bs 179,50",
    gastosPorCategoria: [{ categoria: "Insumos", monto: "Bs 100,00" }],
  });
  // Una sucursal sin ventas igual aparece, con sus gastos.
  assertEquals((r.sucursales[1] as { saldo: string }).saldo, "−Bs 40,00");
  assertEquals(r.periodoAnterior, { ventas: "Bs 400,00", variacionPorcentual: -25 });
});

Deno.test("las herramientas traducen referencias cortas a ids y pasan día y sucursal a la consulta", async () => {
  const known = fresh();
  queries.length = 0;
  const { result } = await runTool("se_venden_juntos", JSON.stringify({ dia: "sábado", sucursalId: "s1" }), ctx, known);
  assertEquals(queries, [{ fn: "ai_pairs", args: { p_branch: "b1", p_dow: 6 } }]);
  // El modelo ve referencias cortas, no UUID.
  assertEquals(result, { sucursal: "Centro", dia: "sábado", pares: [{ a: { ref: "p1", nombre: "Pan" }, b: { ref: "p2", nombre: "Leche" }, veces: 4 }] });
  assertEquals([known.id("p", "p1"), known.id("p", "p2")], ["p1", "p3"]);
  // Con un producto ya visto, ventas_por_dia pasa su id real a la consulta.
  await runTool("ventas_por_dia", JSON.stringify({ productoId: "p2", sucursalId: null }), ctx, known);
  assertEquals(queries[1], { fn: "ai_product_weekdays", args: { p_branch: null, p_product: "p3" } });
});

Deno.test("argumentos que no sirven vuelven como error y no consultan la base", async () => {
  queries.length = 0;
  const err = async (name: string, args: string) => ((await runTool(name, args, ctx, fresh())).result as { error?: string }).error;
  assertEquals(typeof (await err("ventas_por_hora", JSON.stringify({ dia: "feriado" }))), "string");
  assertEquals(typeof (await err("ventas_por_dia", JSON.stringify({ sucursalId: "s9" }))), "string");
  assertEquals(typeof (await err("ventas_por_dia", JSON.stringify({ sucursalId: "b1" }))), "string");
  assertEquals(typeof (await err("ventas_por_dia", JSON.stringify({ productoId: "p9" }))), "string");
  assertEquals(typeof (await err("ventas_por_hora", "{no es json")), "string");
  assertEquals(typeof (await err("borrar_todo", "{}")), "string");
  assertEquals(queries, []);
});

Deno.test("stepLabel lo dice en palabras", () => {
  assertEquals(stepLabel("se_venden_juntos", { dia: "sábado", sucursalId: "s2" }, ctx, fresh()), "Buscó qué se compra junto los sábados en Norte");
  assertEquals(stepLabel("ventas_por_hora", { dia: "lunes" }, ctx, fresh()), "Miró las ventas por hora los lunes");
});

Deno.test("bs escribe montos como la app", () => {
  assertEquals(bs(1439.9), "Bs 1.439,90");
  assertEquals(bs(-5), "−Bs 5,00");
});

Deno.test("checkIdeas descarta lo que no está en los datos, traduce referencias y limpia la evidencia", () => {
  const known = new Refs([{ id: "b1", name: "Centro" }]);
  known.ref("p", "uuid-pan", "Pan");
  known.ref("p", "uuid-leche", "Leche");
  const base = { titulo: "T", sucursalId: "", dia: "", productoIds: [], evidencia: [] };
  const ideas = checkIdeas(
    {
      ideas: [
        { ...base, titulo: "Combo de sábado", texto: "Arma un combo de Pan y Leche.", tipo: "combo", dia: "sábado", productoIds: ["p1", "p2", "p1"], evidencia: ["Sábados: p1 y p2 (p2), 4 veces", "", "x".repeat(121), "a", "b"] },
        { ...base, texto: "Sucursal inventada.", tipo: "gastos", sucursalId: "s7" },
        { ...base, texto: "Producto inventado.", tipo: "catalogo", productoIds: ["p9"] },
        { ...base, texto: "   ", tipo: "horario" },
        { ...base, texto: "x".repeat(281), tipo: "horario" },
        { ...base, titulo: "x".repeat(81), texto: "Título largo.", tipo: "horario" },
        { ...base, texto: "Tipo raro en s1 y p99.", tipo: "regalar", sucursalId: "s1" },
      ],
    },
    known,
  );
  assertEquals(ideas, [
    { title: "Combo de sábado", text: "Arma un combo de Pan y Leche.", type: "combo", branchId: null, day: 6, productIds: ["uuid-pan", "uuid-leche"], evidence: ["Sábados: Pan y Leche Leche, 4 veces", "a", "b"] },
    { title: "T", text: "Tipo raro en Centro y p99.", type: "catalogo", branchId: "b1", day: null, productIds: [], evidence: [] },
  ]);
});

Deno.test("checkIdeas sin ideas o con basura devuelve una lista vacía", () => {
  const known = new Refs();
  assertEquals(checkIdeas(null, known), []);
  assertEquals(checkIdeas({ ideas: "no" }, known), []);
  assertEquals(checkIdeas({ ideas: [] }, known), []);
});
