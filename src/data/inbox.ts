// Bandeja de avisos (/app/bandeja): todos los avisos de la persona (90 días, ver migración 20261206150000_inbox.sql),
// también los que quitó de la campana. RLS deja ver solo los propios. Nunca van a la caché.
import { CATEGORIES, kindsOf, searchPattern, type CategoryId } from "@/lib/notifications";
import { fail } from "./mappers";
import { myBusinesses, NOTIFICATION_SELECT, toNotifications } from "./session";

export const INBOX_PAGE_SIZE = 50;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const TIMESTAMP = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(\.\d+)?(Z|[+-]\d{2}:\d{2})$/;

export interface InboxFilters {
  category?: CategoryId;
  query?: string;
  unread?: boolean;
  starred?: boolean;
  businessId?: string;
  /** Cursor «created_at|id» del último aviso ya mostrado: trae los siguientes, más viejos. */
  after?: string;
}

/** Una página de la Bandeja, del más nuevo al más viejo, y el cursor de la siguiente (si hay más). */
export async function inboxPage(locals: App.Locals, filters: InboxFilters) {
  let query = locals.supabase
    .from("notifications")
    .select(NOTIFICATION_SELECT)
    .order("created_at", { ascending: false })
    .order("id", { ascending: false })
    .limit(INBOX_PAGE_SIZE + 1);
  if (filters.category) query = query.in("kind", kindsOf(filters.category));
  const pattern = searchPattern(filters.query ?? "");
  if (pattern) query = query.like("search", pattern);
  if (filters.unread) query = query.is("read_at", null);
  if (filters.starred) query = query.not("starred_at", "is", null);
  if (filters.businessId) query = query.eq("business_id", filters.businessId);
  // Por fecha y id: varios avisos pueden tener la misma hora (los recordatorios del cron salen juntos).
  // El cursor llega de la URL: solo se usa si es una fecha y un uuid (va dentro de un filtro de PostgREST).
  const [at, id] = filters.after?.split("|") ?? [];
  if (at && id && TIMESTAMP.test(at) && UUID.test(id))
    query = query.or(`created_at.lt."${at}",and(created_at.eq."${at}",id.lt.${id})`);
  const { data, error } = await query;
  fail(error);
  const rows = data ?? [];
  const page = rows.slice(0, INBOX_PAGE_SIZE);
  const last = page.at(-1);
  return {
    notifications: toNotifications(page, myBusinesses(locals)),
    next: rows.length > INBOX_PAGE_SIZE && last ? `${last.created_at}|${last.id}` : undefined,
  };
}

/** Sin leer por categoría (y en total), para los contadores de la Bandeja. */
export async function inboxCounts(locals: App.Locals) {
  const { data, error } = await locals.supabase.from("notifications").select("kind").is("read_at", null).limit(1000);
  fail(error);
  const kinds = (data ?? []).map((n) => n.kind);
  const counts = Object.fromEntries(CATEGORIES.map((c) => [c.id, kinds.filter((k) => kindsOf(c.id).includes(k)).length])) as Record<CategoryId, number>;
  return { all: kinds.length, ...counts };
}
