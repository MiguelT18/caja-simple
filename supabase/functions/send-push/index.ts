// Manda por push cada aviso nuevo de la bandeja. La llama el trigger notifications_push (pg_net) con el
// header x-push-secret; no la llama el navegador. Ver docs/modelo-de-datos.md («Notificaciones push»).
import webpush from "npm:web-push@3.6.7";
import { createClient } from "npm:@supabase/supabase-js@2.118.0";

// Nombre visible de cada plan (como planLabel en src/data/plans.ts; las Edge Functions no importan src/).
const PLAN_LABEL: Record<string, string> = { Gratis: "Libreta", Negocio: "Caja", Pro: "Caja Fuerte", Sucursales: "Sucursales" };
const planName = (plan: unknown) => PLAN_LABEL[String(plan)] ?? String(plan);

webpush.setVapidDetails(Deno.env.get("VAPID_SUBJECT")!, Deno.env.get("VAPID_PUBLIC_KEY")!, Deno.env.get("VAPID_PRIVATE_KEY")!);
const admin = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);
const bs = new Intl.NumberFormat("es-BO", { minimumFractionDigits: 2, maximumFractionDigits: 2 });

// Igual que formatBs de src/lib/format.ts.
const money = (n: number) => `${n < 0 ? "−" : ""}Bs ${bs.format(Math.abs(n))}`;

type Notice = { user_id: string; kind: string; data: Record<string, any> };

// Mismos textos que describe() en src/components/NotificationBell.astro: si cambias uno, cambia el otro.
function describe({ kind, data }: Notice) {
  switch (kind) {
    case "invitation":
      return { title: `${data.owner} te invitó a ${data.business}`, body: [data.jobTitle, data.branch, data.shift && `turno ${data.shift}`].filter(Boolean).join(" · ") };
    case "invitation_answer":
      return data.accepted
        ? { title: `${data.person} aceptó tu invitación`, body: `Ya está en ${data.business}` }
        : { title: `${data.person} rechazó tu invitación`, body: data.business };
    case "cash_mismatch":
      return { title: `Caja descuadrada en ${data.branch}`, body: `Turno ${data.shift}: ${money(Number(data.difference))} de diferencia` };
    case "shift_closed": {
      const diff = Number(data.difference);
      const who = data.person ? `${data.person} lo cerró` : "Se cerró";
      const result = diff === 0 ? "la caja cuadró" : `${diff > 0 ? "sobran" : "faltan"} ${money(Math.abs(diff))}`;
      return { title: `Turno ${String(data.shift).toLowerCase()} cerrado en ${data.branch}`, body: `${who}: ${result}` };
    }
    case "shift_reminder":
      return { title: `Turno ${String(data.shift).toLowerCase()} en ${data.branch}: abre en ${data.minutes === 60 ? "1 hora" : `${data.minutes} minutos`}`, body: `Hora de abrir: ${data.start}` };
    case "shift_late":
      return { title: `Turno ${String(data.shift).toLowerCase()} sin abrir en ${data.branch}`, body: `Debía abrir a las ${data.start}` };
    case "shift_opened_late":
      return { title: `Turno ${String(data.shift).toLowerCase()} abierto tarde en ${data.branch}`, body: `${data.person ?? "Alguien"} lo abrió a las ${data.opened}, ${data.minutes} min después de las ${data.start}` };
    case "shift_opened_early":
      return { title: `Turno ${String(data.shift).toLowerCase()} abierto antes en ${data.branch}`, body: `${data.person ?? "Alguien"} lo abrió a las ${data.opened}, ${data.minutes} min antes de las ${data.start}` };
    case "extra_shift_request":
      return { title: `${data.person} pide abrir el turno ${String(data.shift).toLowerCase()} fuera de horario`, body: [data.branch, data.reason && `«${data.reason}»`].filter(Boolean).join(" · ") };
    case "extra_shift_answer":
      return data.accepted
        ? { title: `${data.person} aceptó tus horas extra`, body: `Ya puedes abrir el turno ${String(data.shift).toLowerCase()} en ${data.branch}` }
        : { title: `${data.person} rechazó tus horas extra`, body: `Turno ${String(data.shift).toLowerCase()} en ${data.branch}` };
    case "shift_closing":
      return { title: `Turno ${String(data.shift).toLowerCase()} en ${data.branch}: cierra en 5 minutos`, body: `Hora de cerrar: ${data.end}. Cuenta la caja y ciérralo.` };
    case "shift_overdue":
      return { title: `Turno ${String(data.shift).toLowerCase()} sin cerrar en ${data.branch}`, body: `Debía cerrar a las ${data.end}${data.person ? ` · lo abrió ${data.person}` : ""}` };
    case "stock_request":
      return { title: `${data.person} pide sumar ${data.qty} de ${data.product}`, body: [data.branch, data.reason && `«${data.reason}»`].filter(Boolean).join(" · ") };
    case "stock_answer":
      return data.accepted
        ? { title: `${data.person} aceptó tu entrada de ${data.qty} ${data.product}`, body: `${data.branch}: el stock ya subió` }
        : { title: `${data.person} rechazó tu entrada de ${data.qty} ${data.product}`, body: `${data.branch}: el stock no cambió` };
    case "stock_received": {
      const note = data.note ? ` · «${data.note}»` : "";
      if (data.received === data.qty) return { title: `${data.person} recibió ${data.qty} de ${data.product}`, body: `${data.branch}: el stock ya subió${note}` };
      return data.received === 0
        ? { title: `A ${data.branch} no le llegó ${data.product}`, body: `${data.person} avisó que no llegó nada: el stock no cambió${note}` }
        : { title: `${data.person} recibió ${data.received} de ${data.qty} ${data.product}`, body: `${data.branch}: faltaron ${data.qty - data.received}; el stock subió ${data.received}${note}` };
    }
    case "wa_handoff":
      return { title: `${data.customer} quiere hablar contigo por WhatsApp`, body: data.reason ? `«${data.reason}» · El asistente dejó de responderle` : "El asistente dejó de responderle" };
    case "stock_move": {
      const n = Math.abs(data.qty);
      const verb =
        data.kind === "entrada" ? (data.pending ? (data.self ? "Enviaste" : "envió") : data.self ? "Sumaste" : "sumó")
        : data.kind === "merma" ? (data.self ? "Restaste" : "restó")
        : data.self ? "Ajustaste" : "ajustó";
      const what = data.kind === "ajuste" ? `${data.product}: ${data.qty > 0 ? "+" : "−"}${n}` : `${n} de ${data.product}${data.kind === "merma" ? ` (${data.loss ?? "merma"})` : ""}`;
      return {
        title: data.self ? `${verb} ${what}` : `${data.person} ${verb} ${what}`,
        body: [data.branch, data.reason && `«${data.reason}»`, data.pending && "La sucursal confirma cuánto llegó"].filter(Boolean).join(" · "),
      };
    }
    case "sale_voided":
      return { title: `${data.person} anuló tu venta de ${money(Number(data.total))}`, body: `${data.branch} · Ya no suma en la caja del turno` };
    case "category_request":
      return { title: `${data.person} propone la categoría «${data.category}»`, body: "Acéptala o recházala en Por pagar" };
    case "category_answer":
      return { title: data.approved ? `Quien es titular aceptó la categoría «${data.category}»` : `Quien es titular no aceptó la categoría «${data.category}»`, body: data.approved ? "Ya la puedes usar en Por pagar" : "Elige otra de la lista" };
    case "fixed_change_request":
      return { title: data.archived ? `Quien es titular quiere quitar el gasto fijo «${data.concept}»` : `Quien es titular quiere cambiar el gasto fijo «${data.concept}»`, body: `${data.branch} · Acéptalo o recházalo en Por pagar` };
    case "fixed_change_answer":
      return { title: data.approved ? `Se aplicó el cambio a «${data.concept}»` : `${data.person} rechazó el cambio a «${data.concept}»`, body: data.approved ? `Lo aceptó todo el equipo de ${data.branch}` : `${data.branch} · El gasto fijo quedó como estaba` };
    case "expense_added":
      return { title: `${data.person ?? "Alguien"} registró un gasto en ${data.branch}`, body: `${data.concept ?? "Gasto"} · ${money(Number(data.amount))}` };
    case "cash_withdrawal":
      return { title: `${data.person ?? "Alguien"} registró un retiro en ${data.branch}`, body: `${money(Number(data.amount))}${data.concept ? ` · ${data.concept}` : ""}` };
    case "low_stock":
      return { title: `Stock bajo: ${data.product}`, body: `Quedan ${data.stock} en ${data.branch} (mínimo ${data.minStock})` };
    case "shift_change":
      return { title: `${data.person} cambió su turno`, body: `${data.from ? `De ${data.from} a ${data.to}` : `Ahora en ${data.to}`} · ${data.branch}` };
    case "plan_expiring":
      return { title: `Tu plan ${planName(data.plan)} de ${data.business} vence ${data.days === 1 ? "mañana" : `en ${data.days} días`}`, body: "Renuévalo para no volver al plan Libreta" };
    case "plan_expired":
      return { title: `${data.business} volvió al plan Libreta`, body: `Venció el plan ${planName(data.plan)}. Tus datos siguen guardados` };
    case "app_release":
      return {
        title: `Salió la versión ${data.version} de Caja Simple`,
        body: data.count > 1 ? `${data.summary} Y ${data.count - 1} ${data.count === 2 ? "novedad más" : "novedades más"}` : data.summary,
      };
    default:
      return { title: "Caja Simple", body: "Tienes un aviso nuevo" };
  }
}

Deno.serve(async (req) => {
  if (req.method !== "POST" || req.headers.get("x-push-secret") !== Deno.env.get("PUSH_WEBHOOK_SECRET")) {
    return new Response("No autorizado", { status: 401 });
  }
  const notice: Notice = await req.json();
  const { data: subs, error } = await admin.from("push_subscriptions").select("id, endpoint, p256dh, auth").eq("user_id", notice.user_id);
  if (error) return new Response(error.message, { status: 500 });

  // Mismo destino que notificationHref (src/data/routes.ts) para los avisos que no son de un negocio.
  const url = notice.kind === "app_release" ? `/app/novedades#v${notice.data.version}` : "/app";
  const payload = JSON.stringify({ ...describe(notice), url });
  const gone: string[] = [];
  let sent = 0;
  await Promise.all(
    (subs ?? []).map(async (s) => {
      try {
        await webpush.sendNotification({ endpoint: s.endpoint, keys: { p256dh: s.p256dh, auth: s.auth } }, payload, { TTL: 60 * 60 * 24 });
        sent++;
      } catch (e) {
        // El navegador dio de baja la suscripción: se borra para no insistir.
        if (e?.statusCode === 404 || e?.statusCode === 410) gone.push(s.id);
        else console.error(e);
      }
    }),
  );
  if (gone.length) await admin.from("push_subscriptions").delete().in("id", gone);
  return Response.json({ sent, removed: gone.length });
});
