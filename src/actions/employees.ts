// Empleados y avisos.
import { ActionError, defineAction } from "astro:actions";
import { z } from "astro/zod";
import { bump, businessVersion, userVersion } from "@/lib/cache";
import { DEFAULT_JOB, MAX_INVITES, inviteRowsFrom } from "@/lib/invites";
import { check, db, limit, name, uuid } from "./shared";

/** Avisos sin responder (invitaciones, pedidos): la campana y la Bandeja no los quitan ni los borran. */
async function pendingIds(sb: ReturnType<typeof db>) {
  const [invites, joins, reopens, extras, stock, deliveries] = await Promise.all([
    sb.from("notifications").select("id, employee:employees!inner(status)").eq("kind", "invitation").eq("employee.status", "invitado"),
    sb.from("notifications").select("id, join:join_requests!inner(status)").eq("join.status", "pendiente"),
    sb.from("notifications").select("id, reopen:reopen_requests!inner(status)").eq("reopen.status", "pendiente"),
    sb.from("notifications").select("id, extra:extra_shift_requests!inner(status)").eq("extra.status", "pendiente"),
    sb.from("notifications").select("id, stock:stock_requests!inner(status)").eq("stock.status", "pendiente"),
    sb.from("notifications").select("id, delivery:stock_deliveries!inner(status)").eq("delivery.status", "pendiente"),
  ]);
  const all = [invites, joins, reopens, extras, stock, deliveries];
  check(all.find((r) => r.error)?.error ?? null);
  return all.flatMap((r) => (r.data ?? []).map((n) => n.id));
}

export const employees = {
  inviteEmployee: defineAction({
    accept: "form",
    // `person` es lo escrito en el campo (nombre o correo). Si se eligió a alguien de las sugerencias encontrado
    // por nombre, llega `personId` y se invita por su cuenta; si no, `person` tiene que ser un correo completo.
    input: z
      .object({
        businessId: uuid,
        branchId: uuid,
        shiftId: z.uuid("Elige un turno"),
        person: z.string().trim().min(1, "Escribe su nombre o su correo").max(160),
        personId: z.union([uuid, z.literal("")]).optional(),
        jobTitle: name(60, "Escribe el puesto"),
      })
      .superRefine((v, ctx) => {
        if (!v.personId && !z.email().safeParse(v.person).success)
          ctx.addIssue({ code: "custom", path: ["person"], message: "Elige a la persona de la lista o escribe su correo completo." });
      }),
    handler: async ({ businessId, branchId, shiftId, person, personId, jobTitle }, context) => {
      const sb = db(context);
      // Invitar a un correo sin cuenta manda un correo: el límite evita usar la app para mandar spam.
      await limit(context, "invite", 10, 60 * 60);
      const { data: shift } = await sb.from("shifts").select("branch_id").eq("id", shiftId).single();
      if (shift?.branch_id !== branchId)
        throw new ActionError({ code: "BAD_REQUEST", message: "Ese turno es de otra sucursal. Elige uno de la sucursal seleccionada." });
      // La invitación queda pendiente hasta que la persona la acepte desde su bandeja. Con cuenta, le llega el aviso;
      // sin cuenta, la base le manda el correo de invitación (send-invite) y el aviso llega al crear la cuenta.
      // Por cuenta, el correo va vacío y lo completa la base (private.link_invited_employee): la dueña no lo conoce.
      const { error } = await sb
        .from("employees")
        .insert({
          business_id: businessId,
          branch_id: branchId,
          shift_ids: [shiftId],
          ...(personId ? { person_id: personId, email: "" } : { email: person.toLowerCase() }),
          job_title: jobTitle,
        })
        .select("id")
        .single();
      check(error, "Esa persona ya está en tu equipo.");
      return { ok: true };
    },
  }),

  /**
   * Invitar a varias personas de una vez (Empleados › Invitar): una fila por persona con su puesto, sucursal y turno.
   * Todo o nada: si alguna ya está en el equipo, no se invita a nadie y el aviso dice quién.
   */
  inviteEmployees: defineAction({
    accept: "form",
    input: z.object({
      businessId: uuid,
      invitePerson: z.array(z.string().max(160)).max(MAX_INVITES, `Invita hasta ${MAX_INVITES} personas por vez.`).default([]),
      invitePersonId: z.array(z.string()).max(MAX_INVITES).default([]),
      inviteJob: z.array(z.string()).max(MAX_INVITES).default([]),
      inviteBranch: z.array(z.string()).max(MAX_INVITES).default([]),
      inviteShift: z.array(z.string()).max(MAX_INVITES).default([]),
      inviteRole: z.array(z.string()).max(MAX_INVITES).default([]),
    }),
    handler: async ({ businessId, ...form }, context) => {
      const sb = db(context);
      const { data: shifts, error: shiftsError } = await sb.from("shifts").select("id, branch_id, branches!inner(business_id)").eq("branches.business_id", businessId);
      check(shiftsError);
      const result = inviteRowsFrom(form, (shifts ?? []).map((s) => ({ id: s.id, branchId: s.branch_id })));
      if ("error" in result) throw new ActionError({ code: "BAD_REQUEST", message: result.error });
      const { rows } = result;
      // Invitar a un correo sin cuenta manda un correo: el límite (por persona) evita usar la app para mandar spam.
      for (const _ of rows) await limit(context, "invite", 10, 60 * 60);

      // Quién ya está (o ya fue invitado): se dice por su nombre antes de insertar, en vez del error genérico de la base.
      const { data: existing, error: existingError } = await sb.from("employees").select("person_id, email").eq("business_id", businessId);
      check(existingError);
      const taken = rows.find((r) => existing?.some((e) => (r.personId ? e.person_id === r.personId : e.email.toLowerCase() === r.email)));
      if (taken) throw new ActionError({ code: "CONFLICT", message: `${taken.person} ya está en tu equipo o tiene una invitación pendiente. Quítala de la lista.` });

      // La invitación queda pendiente hasta que cada persona la acepte (ver inviteEmployee).
      const { error } = await sb.from("employees").insert(
        rows.map((r) => ({
          business_id: businessId,
          branch_id: r.branchId,
          shift_ids: [r.shiftId],
          ...(r.personId ? { person_id: r.personId, email: "" } : { email: r.email }),
          job_title: r.jobTitle,
          handles_cash: r.handlesCash,
        })),
      );
      check(error, "Alguien de la lista ya está en tu equipo.");
      const message = rows.length === 1 ? `Invitamos a ${rows[0].person}. Le avisamos para que acepte.` : `Invitamos a ${rows.length} personas. Les avisamos para que acepten.`;
      return { ok: true, toast: { message, tone: "success" as const } };
    },
  }),

  /**
   * Sugerencias de cuentas al escribir el nombre o el correo de quien se invita. La base acota quién puede buscar
   * y qué ve: por nombre, el correo llega enmascarado (`byEmail: false`).
   */
  searchPeople: defineAction({
    // Sin businessId: al crear el primer negocio, para invitar al equipo (la base lo acota a quien no tiene ninguno).
    input: z.object({ businessId: uuid.optional(), query: z.string().trim().max(120), page: z.number().int().min(1).max(1000).default(1) }),
    handler: async ({ businessId, query, page }, context) => {
      if (!query) return { people: [], total: 0, page };
      // El límite evita recorrer las cuentas de todos a fuerza de búsquedas.
      await limit(context, "search", 30, 60);
      // El tipo generado no admite null en p_business, pero la función sí (20261110160000_search_people_first_business.sql).
      const { data, error } = await db(context).rpc("search_people", { p_business: businessId ?? (null as unknown as string), p_query: query, p_page: page });
      check(error);
      return {
        // La base devuelve 5 por página y el total en cada fila.
        people: (data ?? []).map((p) => ({
          id: p.id,
          email: p.email,
          byEmail: p.by_email,
          name: `${p.first_name} ${p.last_name}`.trim(),
          avatarUrl: p.avatar_url ?? undefined,
        })),
        total: Number(data?.[0]?.total ?? 0),
        page,
      };
    },
  }),

  respondInvitation: defineAction({
    accept: "form",
    input: z.object({ employeeId: uuid, accept: z.enum(["true", "false"]).transform((v) => v === "true") }),
    handler: async ({ employeeId, accept }, context) => {
      const sb = db(context);
      // Al rechazar, la persona nunca llega a ver el negocio: el middleware no lo invalidaría y el equipo de la dueña quedaría viejo.
      const { data: invite } = await sb.from("employees").select("business_id").eq("id", employeeId).maybeSingle();
      const { error } = await sb.rpc("respond_invitation", { p_employee: employeeId, p_accept: accept });
      check(error);
      if (invite) await bump(businessVersion(invite.business_id));
      return { ok: true };
    },
  }),

  /** Pedir unirse a un negocio de Buscar. La base revisa que esté en la lista y que la persona no esté ya. */
  requestJoin: defineAction({
    accept: "form",
    input: z.object({
      businessId: uuid,
      // nullish: sin el campo (negocio de una sola sucursal) o con «La que necesiten» (""), Astro manda null.
      branchId: z.union([uuid, z.literal("")]).nullish().transform((v) => v || undefined),
      message: z.string().trim().max(300, "Usa 300 caracteres o menos").nullish().transform((v) => v || undefined),
    }),
    handler: async ({ businessId, branchId, message }, context) => {
      // Cada pedido le llega a la dueña como aviso y push: el límite evita usarlo para molestar.
      await limit(context, "join", 10, 60 * 60);
      const { error } = await db(context).rpc("request_join", { p_business: businessId, p_branch: branchId, p_message: message });
      check(error);
      return { ok: true };
    },
  }),

  /** La dueña responde: al aceptar elige sucursal, turno y puesto, y la persona entra activa al equipo. */
  answerJoin: defineAction({
    accept: "form",
    input: z
      .object({
        requestId: uuid,
        accept: z.enum(["true", "false"]).transform((v) => v === "true"),
        branchId: z.union([uuid, z.literal("")]).optional(),
        shiftId: z.union([uuid, z.literal("")]).optional(),
        jobTitle: z.string().trim().max(60).nullish(),
      })
      .superRefine((v, ctx) => {
        if (!v.accept) return;
        if (!v.branchId) ctx.addIssue({ code: "custom", path: ["branchId"], message: "Elige una sucursal" });
        if (!v.shiftId) ctx.addIssue({ code: "custom", path: ["shiftId"], message: "Elige un turno" });
        if (!v.jobTitle) ctx.addIssue({ code: "custom", path: ["jobTitle"], message: "Escribe el puesto" });
      }),
    handler: async ({ requestId, accept, branchId, shiftId, jobTitle }, context) => {
      const sb = db(context);
      const { data: request } = await sb.from("join_requests").select("business_id, person_id").eq("id", requestId).maybeSingle();
      const { error } = await sb.rpc("answer_join", {
        p_request: requestId,
        p_accept: accept,
        p_branch: branchId || undefined,
        p_shift: shiftId || undefined,
        p_job_title: jobTitle ?? undefined,
      });
      check(error);
      // A la persona le aparece el negocio sin esperar a que venza su sesión en caché.
      if (request && accept) await Promise.all([bump(businessVersion(request.business_id)), bump(userVersion(request.person_id))]);
      return { ok: true };
    },
  }),

  markNotificationsRead: defineAction({
    accept: "form",
    // Sin `id`, marca todos; con `id` repetido, solo esos (los que se vieron en la bandeja).
    input: z.object({ id: z.array(uuid).max(100).optional() }),
    handler: async ({ id }, context) => {
      let query = db(context).from("notifications").update({ read_at: new Date().toISOString() }).is("read_at", null);
      if (id?.length) query = query.in("id", id);
      const { error } = await query;
      check(error);
      return { ok: true };
    },
  }),

  /** Quita un aviso de la campana: queda leído y sigue en la Bandeja (/app/bandeja). */
  dismissNotification: defineAction({
    accept: "form",
    input: z.object({ id: uuid }),
    handler: async ({ id }, context) => {
      const now = new Date().toISOString();
      // RLS solo deja tocar los propios; la base solo deja cambiar read_at, dismissed_at y starred_at.
      check((await db(context).from("notifications").update({ read_at: now, dismissed_at: now }).eq("id", id)).error);
      return { ok: true };
    },
  }),

  /** «Limpiar» la campana: quita todo lo que no está pendiente (siguen en la Bandeja, leídos). */
  clearNotifications: defineAction({
    accept: "form",
    handler: async (_input, context) => {
      const sb = db(context);
      const keep = await pendingIds(sb);
      const now = new Date().toISOString();
      let query = sb.from("notifications").update({ read_at: now, dismissed_at: now }).is("dismissed_at", null);
      if (keep.length) query = query.not("id", "in", `(${keep.join(",")})`);
      check((await query).error);
      return { ok: true };
    },
  }),

  /** Bandeja: volver a marcar como no leídos. Vuelven también a la campana. */
  markNotificationsUnread: defineAction({
    accept: "form",
    input: z.object({ id: z.array(uuid).min(1).max(100) }),
    handler: async ({ id }, context) => {
      check((await db(context).from("notifications").update({ read_at: null, dismissed_at: null }).in("id", id)).error);
      return { ok: true };
    },
  }),

  /** Bandeja: destacar o quitar el destacado. Lo destacado no se borra a los 90 días. */
  starNotifications: defineAction({
    accept: "form",
    input: z.object({ id: z.array(uuid).min(1).max(100), starred: z.enum(["true", "false"]).transform((v) => v === "true") }),
    handler: async ({ id, starred }, context) => {
      check((await db(context).from("notifications").update({ starred_at: starred ? new Date().toISOString() : null }).in("id", id)).error);
      return { ok: true };
    },
  }),

  /** Bandeja: borrar para siempre. Lo pendiente (invitaciones, pedidos sin responder) no se borra: ahí se responde. */
  deleteNotifications: defineAction({
    accept: "form",
    input: z.object({ id: z.array(uuid).min(1).max(100) }),
    handler: async ({ id }, context) => {
      const sb = db(context);
      const keep = new Set(await pendingIds(sb));
      const gone = id.filter((x) => !keep.has(x));
      // RLS («Borrar tus avisos») solo deja borrar los propios.
      if (gone.length) check((await sb.from("notifications").delete().in("id", gone)).error);
      return { ok: true, kept: id.length - gone.length };
    },
  }),

  /** Cambia el puesto, la sucursal, los turnos (uno o más, de esa sucursal) y el margen para abrirlos de alguien del equipo. */
  reassignEmployee: defineAction({
    accept: "form",
    input: z.object({
      id: uuid,
      branchId: uuid,
      shiftIds: z.array(uuid).min(1, "Elige al menos un turno").max(20),
      // Vacío vuelve al puesto por defecto, como al invitar.
      jobTitle: z.string().trim().max(60, "Máximo 60 caracteres").nullish().transform((v) => v || DEFAULT_JOB),
      openEarlyMin: z.coerce.number({ error: "Escribe los minutos" }).int("Escribe minutos enteros").min(0, "Desde 0").max(240, "Hasta 240 minutos"),
      openLateMin: z.coerce.number({ error: "Escribe los minutos" }).int("Escribe minutos enteros").min(0, "Desde 0").max(240, "Hasta 240 minutos"),
      // Sin el campo (negocios que no son restaurante), no cambia.
      role: z.enum(["caja", "mesero"]).nullish(),
    }),
    handler: async ({ id, branchId, shiftIds, jobTitle, openEarlyMin, openLateMin, role }, context) => {
      const sb = db(context);
      // Invitar a un correo sin cuenta manda un correo: el límite evita usar la app para mandar spam.
      await limit(context, "invite", 10, 60 * 60);
      // La base exige que todos sean de esa sucursal (private.check_employee_shifts).
      const { error } = await sb.from("employees").update({ branch_id: branchId, shift_ids: shiftIds, job_title: jobTitle, open_early_min: openEarlyMin, open_late_min: openLateMin, ...(role && { handles_cash: role === "caja" }) }).eq("id", id).select("id").single();
      check(error);
      return { ok: true };
    },
  }),

  /** La dueña pasa el negocio a alguien del equipo; ella queda en su lugar (private.transfer_ownership). */
  transferOwnership: defineAction({
    accept: "form",
    input: z.object({ id: uuid }),
    handler: async ({ id }, context) => {
      check((await db(context).rpc("transfer_ownership", { p_employee: id })).error);
      return { ok: true };
    },
  }),

  removeEmployee: defineAction({
    accept: "form",
    input: z.object({ id: uuid }),
    handler: async ({ id }, context) => {
      const { error } = await db(context).from("employees").delete().eq("id", id);
      check(error);
      return { ok: true };
    },
  }),
};
