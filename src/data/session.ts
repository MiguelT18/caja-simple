// La sesión de la persona: perfil, negocios a los que pertenece y bandeja de avisos.
// La carga el middleware una vez por petición (locals.session); las páginas la leen con estas funciones.
import { businessVersion, cached, userVersion } from "@/lib/cache";
import { today } from "@/lib/dates";
import type { Tables } from "@/lib/database.types";
import type { Supabase } from "@/lib/supabase";
import { EMPLOYEE_COLUMNS, fail, toBranch, toBusiness, toEmployee, toPerson, toShift } from "./mappers";
import type { Branch, Business, Employee, Notification, Person, Shift } from "./types";
import { asPlan } from "./plans";

export type Role = "dueño" | "empleado";

export interface Membership {
  business: Business;
  role: Role;
  /** Sucursales a las que la persona tiene acceso en este negocio. */
  branches: Branch[];
  /** Su ficha de empleado, si trabaja ahí. */
  employee?: Employee;
}

export interface SessionData {
  user: Person;
  memberships: Membership[];
  /** Los avisos más recientes de la bandeja y cuántos hay sin leer en total. */
  notifications: Notification[];
  unread: number;
  /** Si es afiliada (docs/planes-de-suscripcion.md › Afiliados): su código para el link /r/<código> y su % (0,3 = 30%). */
  affiliate: { code: string; rate: number } | null;
}

type Locals = App.Locals;

export const fullName = (p: { firstName: string; lastName: string }) => `${p.firstName} ${p.lastName}`.trim();

/** Punto de partida al crear un negocio o una sucursal; la dueña los cambia en el mismo formulario. */
export const defaultShifts: { name: string; start: string; end: string; tone: Shift["tone"] }[] = [
  { name: "Mañana", start: "07:00", end: "14:00", tone: "morning" },
  { name: "Tarde", start: "14:00", end: "21:00", tone: "afternoon" },
  { name: "Noche", start: "21:00", end: "23:59", tone: "night" },
];

/** La cuenta ya no existe (se borró), pero su token sigue firmado hasta que vence: el middleware cierra la sesión. */
export class MissingProfile extends Error {}

/** Perfil y negocios de la persona: los que tiene como dueña y en los que trabaja. */
export async function loadSession(sb: Supabase, userId: string): Promise<SessionData> {
  // Perfil y negocios cambian poco: van a la caché. Los avisos, siempre frescos.
  const rows = () =>
    Promise.all([
      sb.from("profiles").select("*").eq("id", userId).maybeSingle(),
      sb.from("businesses").select("*, branches(*)").order("created_at"),
      sb.from("employees").select(EMPLOYEE_COLUMNS).eq("person_id", userId).eq("status", "activo"),
      sb.from("affiliates").select("code, rate").eq("id", userId).eq("active", true).maybeSingle(),
    ]).then(([profile, businesses, employments, affiliate]) => {
      fail(profile.error);
      // Se lanza (no se devuelve): así no queda en la caché.
      if (!profile.data) throw new MissingProfile();
      fail(businesses.error);
      fail(employments.error);
      fail(affiliate.error);
      return {
        profile: profile.data,
        businesses: businesses.data ?? [],
        employments: employments.data ?? [],
        affiliate: affiliate.data ? { code: affiliate.data.code, rate: Number(affiliate.data.rate) } : null,
      };
    });
  const [{ profile, businesses, employments, affiliate }, inbox, unread] = await Promise.all([
    cached(`s:${userId}`, 600, rows, (r) => [userVersion(userId), ...r.businesses.map((b) => businessVersion(b.id))]),
    // La campana: lo que no se quitó. Lo quitado sigue en la Bandeja (src/data/inbox.ts).
    sb.from("notifications").select(NOTIFICATION_SELECT).is("dismissed_at", null).order("created_at", { ascending: false }).limit(60),
    sb.from("notifications").select("id", { count: "exact", head: true }).is("read_at", null).is("dismissed_at", null),
  ]);
  fail(inbox.error);
  fail(unread.error);

  const memberships = businesses.map(({ branches, ...b }): Membership => {
    const employee = employments.find((e) => e.business_id === b.id);
    const owner = b.owner_id === userId;
    // El cron baja el plan a Gratis una vez al día; mientras tanto, vencido ya cuenta como Gratis (como en la base).
    const expired = b.plan_until !== null && b.plan_until < today();
    return {
      business: {
        ...toBusiness(b),
        plan: expired ? "Gratis" : asPlan(b.plan),
        planUntil: expired ? undefined : (b.plan_until ?? undefined),
        trial: (!expired && b.trial) || undefined,
      },
      role: owner ? "dueño" : "empleado",
      branches: branches
        .filter((br) => owner || br.id === employee?.branch_id)
        .sort((x, y) => x.created_at.localeCompare(y.created_at))
        .map(toBranch),
      employee: employee && toEmployee(employee),
    };
  });
  // Primero los negocios propios, después donde trabaja.
  memberships.sort((a, b) => (a.role === b.role ? 0 : a.role === "dueño" ? -1 : 1));
  const notifications = toNotifications(inbox.data ?? [], memberships);
  // Una sesión cacheada de antes de los afiliados no trae el campo.
  return { user: toPerson(profile), memberships, notifications, unread: unread.count ?? 0, affiliate: affiliate ?? null };
}

/** Columnas de un aviso y el estado de lo que responde (para saber si sigue pendiente). La usan la campana y la Bandeja. */
export const NOTIFICATION_SELECT =
  "*, employee:employees(status), reopen:reopen_requests(status), join:join_requests(status), stock:stock_requests(status), extra:extra_shift_requests(status, expires_at), delivery:stock_deliveries(status)";

type NotificationRow = Tables<"notifications"> & {
  employee: { status: string } | null;
  reopen: { status: string } | null;
  join: { status: string } | null;
  stock: { status: string } | null;
  extra: { status: string; expires_at: string } | null;
  delivery: { status: string } | null;
};

/** Filas de `notifications` (con NOTIFICATION_SELECT) → avisos, con su sucursal si la ves. */
export function toNotifications(rows: NotificationRow[], memberships: Membership[]): Notification[] {
  // Los avisos guardan el nombre de la sucursal, no su id: se busca entre las que ves en ese negocio.
  // shortcut: si la sucursal cambió de nombre después del aviso, ese aviso lleva al negocio; guardar branch_id en notifications si molesta.
  const branchOf = (businessId: string | null, name: unknown) =>
    typeof name === "string" ? memberships.find((m) => m.business.id === businessId)?.branches.find((b) => b.name === name)?.id : undefined;
  return rows.map(
    (n) =>
      ({
        id: n.id,
        kind: n.kind,
        businessId: n.business_id ?? undefined,
        branchId: branchOf(n.business_id, (n.data as { branch?: unknown } | null)?.branch),
        createdAt: n.created_at,
        read: n.read_at !== null,
        starred: n.starred_at !== null,
        data: n.data,
        employeeId: n.employee_id ?? undefined,
        requestId: n.reopen_request_id ?? n.extra_request_id ?? n.join_request_id ?? n.stock_request_id ?? n.stock_delivery_id ?? undefined,
        // Horas extra: vence sin respuesta en expires_at (como private.notification_pending), aunque el cron no lo marcó aún.
        ...(n.extra && {
          expiresAt: n.extra.expires_at,
          expired: n.extra.status === "vencida" || (n.extra.status === "pendiente" && Date.parse(n.extra.expires_at) <= Date.now()),
        }),
        pending:
          n.kind === "reopen_request" || n.kind === "reopen_sent"
            ? n.reopen?.status === "pendiente"
            : n.kind === "extra_shift_request"
              ? n.extra?.status === "pendiente" && Date.parse(n.extra.expires_at) > Date.now()
              : n.kind === "join_request"
                ? n.join?.status === "pendiente"
                : n.kind === "stock_request"
                  ? n.stock?.status === "pendiente"
                  : n.kind === "stock_delivery"
                    ? n.delivery?.status === "pendiente"
                    : n.employee?.status === "invitado",
      }) as unknown as Notification,
  );
}

const session = (locals: Locals) => {
  if (!locals.session) throw new Error("Sin sesión: el middleware carga la sesión en /app");
  return locals.session;
};

export const currentUser = (locals: Locals) => session(locals).user;
/** Cómo ve las horas la persona con sesión (24 sin sesión): para shiftHours, formatTime y TimeInput. */
export const timeFormatOf = (locals: Locals) => locals.session?.user.timeFormat ?? "24";
export const myBusinesses = (locals: Locals) => session(locals).memberships;
export const myAffiliate = (locals: Locals) => session(locals).affiliate;
export const inbox = (locals: Locals) => ({ notifications: session(locals).notifications, unread: session(locals).unread });
export const membership = (locals: Locals, businessSlug: string) => myBusinesses(locals).find((m) => m.business.slug === businessSlug);

/** Para /app/cuenta: el perfil, si tiene la verificación en dos pasos activa y si entra con contraseña o solo con Google. */
export async function accountSettings(locals: Locals) {
  const [{ data: factors }, { data: hasPassword }] = await Promise.all([locals.supabase.auth.mfa.listFactors(), locals.supabase.rpc("has_password")]);
  // Donde trabaja como empleada: puede cambiar su turno entre los vigentes de su sucursal.
  const jobs = myBusinesses(locals).filter((m) => m.role === "empleado" && m.employee && m.branches[0]);
  const { data: shiftRows } = jobs.length
    ? await locals.supabase.from("shifts").select("*").in("branch_id", jobs.map((m) => m.branches[0].id)).is("archived_at", null).order("position")
    : { data: [] };
  return {
    user: session(locals).user,
    jobs: jobs.map((m) => ({
      business: m.business,
      branch: m.branches[0],
      employee: m.employee!,
      shifts: (shiftRows ?? []).filter((s) => s.branch_id === m.branches[0].id).map(toShift),
    })),
    totpFactorId: factors?.totp[0]?.id,
    hasPassword: hasPassword ?? false,
  };
}
