// Datos de ejemplo para las vistas bloqueadas de lo que es de un plan pago (LockedPreview.astro, PaidPreview.tsx).
// Son inventados: nunca salen de la base, así que con el plan bloqueado no se consulta nada de pago.
import type { EmployeeRow } from "@/components/app/EmployeesTable";
import type { CatalogEntry } from "@/data/business";
import type { Promotion } from "@/data/promotions";
import type { AiIdea, BusinessStats } from "@/data/stats";
import type { SalonReport } from "@/data/tables";
import type { Expense, Sale } from "@/data/types";
import { addDays } from "@/lib/dates";

/** Dos semanas de ventas y gastos, hasta hoy, con lo vendido por producto (como `saleLines`). */
export function sampleReport(today: string) {
  const sales: Sale[] = [];
  const expenses: Expense[] = [];
  const lines = new Map<string, { name: string; qty: number; price: number; discount: number }[]>();
  const sold = [
    ["Pan de batalla", 0.5, 60],
    ["Leche entera 1 L", 7, 8],
    ["Gaseosa 2 L", 12, 5],
    ["Arroz 1 kg", 9, 4],
    ["Huevos (maple)", 28, 1],
  ] as const;
  const amounts = [420, 515, 380, 610, 720, 890, 340, 450, 530, 400, 640, 780, 930, 360];
  amounts.forEach((total, i) => {
    const date = addDays(today, i - amounts.length + 1);
    const [name, price, qty] = sold[i % sold.length];
    for (const [n, share, payment] of [[0, 0.65, "efectivo"], [1, 0.35, "qr"]] as const) {
      const id = `ejemplo-${i}-${n}`;
      sales.push({ id, date, total: Math.round(total * share), voided: null, payment } as Sale);
      lines.set(id, [{ name, price, qty: qty + i, discount: 0 }]);
    }
    if (i % 3 === 0) expenses.push({ date, amount: 90 + i * 12, category: ["Insumos", "Servicios", "Transporte"][(i / 3) % 3], voided: null } as Expense);
  });
  return { moves: { sales, expenses }, lines };
}

/** Lo que el Resumen muestra desde el plan Caja. */
export const sampleInsights = (today: string) => ({
  total: 8365,
  change: 12 as number | null,
  peakHour: 18,
  bestDay: 6,
  worstDay: 2,
  quiet: [
    { id: "q1", name: "Vinagre 1 L", stock: 14, lastSale: addDays(today, -48) },
    { id: "q2", name: "Velas (paquete)", stock: 9, lastSale: null },
  ] satisfies BusinessStats["quiet"],
});

export const sampleIdeas: AiIdea[] = [
  {
    type: "combo",
    title: "Arma un combo de desayuno",
    text: "Vende pan y leche juntos a un precio un poco menor que por separado.",
    branchId: null,
    day: null,
    productIds: [],
    evidence: ["Se compraron juntos 34 veces este mes"],
  },
  {
    type: "promocion",
    title: "Mueve el martes",
    text: "Prueba un 10 % en gaseosas los martes, tu día más flojo.",
    branchId: null,
    day: 2,
    productIds: [],
    evidence: ["El martes vendes 28 % menos que el promedio"],
  },
  {
    type: "inventario",
    title: "Repón antes del sábado",
    text: "El arroz se te acaba el día que más vendes.",
    branchId: null,
    day: 6,
    productIds: [],
    evidence: ["Quedan 6 y vendes 9 cada sábado"],
  },
];

export const sampleProducts = [
  { id: "p1", name: "Pan de batalla" },
  { id: "p2", name: "Leche entera 1 L" },
  { id: "p3", name: "Gaseosa 2 L" },
];

export function samplePromotions(today: string): Promotion[] {
  const base = { percent: null, price: null, buy: null, pay: null, branchIds: null, weekdays: null, startsOn: null, endsOn: null, active: true };
  return [
    { ...base, id: "pr1", name: "Martes de gaseosas", kind: "percent", percent: 10, weekdays: [2], productIds: ["p3"] },
    { ...base, id: "pr2", name: "Lleva 3 panes, paga 2", kind: "bundle", buy: 3, pay: 2, productIds: ["p1"] },
    { ...base, id: "pr3", name: "Leche a precio especial", kind: "price", price: 6.5, endsOn: addDays(today, 7), productIds: ["p2"] },
  ];
}

export const sampleTeam: EmployeeRow[] = (
  [
    ["Ana Quispe", "Cajera", "Mañana", "morning"],
    ["Luis Mamani", "Vendedor", "Tarde", "afternoon"],
    ["Carla Flores", "Vendedora", "Noche", "night"],
  ] as const
).map(([name, role, shift, tone], i) => ({
  id: `e${i}`,
  avatarSeed: name,
  name,
  email: `${name.split(" ")[0].toLowerCase()}@ejemplo.test`,
  role,
  branchId: "b1",
  branch: "Centro",
  shiftIds: [`s${i}`],
  shifts: [{ name: shift, tone }],
  openEarlyMin: 15,
  openLateMin: 15,
  active: true,
}));

export const sampleBranches = [{ id: "b1", name: "Centro" }];

export const sampleCatalog = [
  ["p1", "Pan de batalla", 0.5, 120],
  ["p2", "Leche entera 1 L", 7, 24],
  ["p3", "Gaseosa 2 L", 12, 18],
].map(([id, name, price, stock]) => ({
  id: id as string,
  name: name as string,
  extraCategoryIds: [],
  attributes: {},
  soldIn: [{ branchId: "b1", branch: "Centro", price: price as number, stock: stock as number, minStock: null, low: false }],
})) satisfies CatalogEntry[];

/** El salón de un restaurante, para la vista bloqueada de Reportes. */
export const sampleSalon = (today: string): SalonReport => ({
  waiters: [
    { name: "Mesero de ejemplo", tabs: 34, total: 3910, average: 115 },
    { name: "Mesera de ejemplo", tabs: 27, total: 2835, average: 105 },
  ],
  voids: [{ at: `${today}T17:10:00Z`, tab: "Mesa 4", name: "Pollo a la brasa", qty: 1, amount: 35, reason: "Se equivocó al anotar", person: "Cajera de ejemplo", waste: false }],
  prep: [
    { station: "Parrilla", hour: 12, minutes: 18.5, dishes: 42 },
    { station: "Cocina", hour: 12, minutes: 9, dishes: 30 },
  ],
});
