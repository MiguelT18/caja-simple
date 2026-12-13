// Categorías de la Bandeja (/app/bandeja): cada tipo de aviso va a una. Al agregar un tipo de aviso, súmalo aquí
// (el test falla si queda uno sin categoría) y su texto en src/components/notifications/describe.ts.
import type { Database } from "./database.types";

export type NotificationKind = Database["public"]["Enums"]["notification_kind"];

export const CATEGORIES = [
  { id: "turnos", label: "Turnos, caja y mesas" },
  { id: "inventario", label: "Inventario" },
  { id: "equipo", label: "Equipo" },
  { id: "plan", label: "Plan y novedades" },
  { id: "asistente", label: "Asistente" },
] as const;

export type CategoryId = (typeof CATEGORIES)[number]["id"];

const KINDS: Record<CategoryId, NotificationKind[]> = {
  turnos: [
    "shift_closed",
    "cash_mismatch",
    "shift_reminder",
    "shift_late",
    "shift_overdue",
    "shift_closing",
    "shift_opened_late",
    "shift_opened_early",
    "shift_change",
    "extra_shift_request",
    "extra_shift_answer",
    "reopen_request",
    "reopen_answer",
    "reopen_sent",
    "sale_voided",
    "expense_added",
    "cash_withdrawal",
    "category_request",
    "category_answer",
    "fixed_change_request",
    "fixed_change_answer",
    // Mesas y cocina.
    "dish_ready",
    "void_request",
    "table_call",
  ],
  inventario: ["low_stock", "stock_request", "stock_answer", "stock_delivery", "stock_received", "stock_move"],
  equipo: ["invitation", "invitation_answer", "join_request", "join_answer", "ownership"],
  plan: ["plan_expiring", "plan_expired", "app_release"],
  asistente: ["wa_handoff", "ai_ideas_ready"],
};

/** Tipos de aviso de una categoría (para filtrar en la base). */
export const kindsOf = (category: CategoryId): NotificationKind[] => KINDS[category];

/** Categoría de un tipo de aviso. */
export function categoryOf(kind: NotificationKind): CategoryId {
  return (Object.keys(KINDS) as CategoryId[]).find((c) => KINDS[c].includes(kind)) ?? "turnos";
}

export const isCategory = (value: string | null | undefined): value is CategoryId => CATEGORIES.some((c) => c.id === value);

/** Lo escrito en el buscador, como lo guarda la columna `search` (minúsculas, sin tildes) y escapado para `like`. */
export function searchPattern(query: string): string | undefined {
  const folded = query
    .trim()
    .toLowerCase()
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/[\\%_]/g, (c) => `\\${c}`);
  return folded ? `%${folded}%` : undefined;
}
