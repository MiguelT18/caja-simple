// Qué dice cada aviso (ícono, título, detalle y tono). Lo usan la campana (NotificationBell) y la Bandeja (/app/bandeja).
// Al agregar un tipo de aviso: su caso aquí y su categoría en src/lib/notifications.ts.
import { AlarmClock, ArrowLeftRight, CalendarClock, ChefHat, CircleCheck, CircleX, ClipboardCheck, Clock, ConciergeBell, Crown, HandCoins, Hourglass, Lightbulb, MessageCircle, PackageCheck, PackageMinus, PackagePlus, PackageX, Repeat, RotateCcw, Sparkles, Tags, TriangleAlert, Truck, UserCheck, UserPlus, UserX, Wallet } from "@lucide/astro";
import type { Notification } from "@/data/types";
import { clock, shortDate, today } from "@/lib/dates";
import { formatBs } from "@/lib/format";
import { planLabel } from "@/data/plans";

/** El plan del aviso (el id que guarda la base) con su nombre visible. */
const planName = (plan: unknown) => planLabel[plan as keyof typeof planLabel] ?? String(plan);

// «de hoy», «de ayer» o la fecha del turno.
const dayOf = (date: string) => (date === today() ? "de hoy" : `del ${shortDate(date)}`);

export function describe(n: Notification): { icon: typeof AlarmClock; title: string; detail: string; tone?: string } {
  switch (n.kind) {
    case "invitation": {
      const { owner, business, jobTitle, branch, shift } = n.data;
      return {
        icon: UserPlus,
        title: `${owner} te invitó a ${business}`,
        detail: [jobTitle, branch, shift && `turno ${shift}`].filter(Boolean).join(" · "),
      };
    }
    case "dish_ready":
      return { icon: ChefHat, title: `${n.data.table}: ${n.data.qty} ${n.data.name} ${n.data.qty === 1 ? "listo" : "listos"}`, detail: `${n.data.branch} · Recógelo y márcalo entregado`, tone: "success" };
    case "void_request":
      return { icon: CircleX, title: `${n.data.person} pide anular ${n.data.qty} ${n.data.name}`, detail: `${n.data.branch} · ${n.data.table} · «${n.data.reason}»`, tone: "warning" };
    case "table_call":
      return { icon: ConciergeBell, title: n.data.call === "cuenta" ? `${n.data.table} pide la cuenta` : `${n.data.table} te llama`, detail: n.data.branch, tone: "warning" };
    case "invitation_answer":
      return n.data.accepted
        ? { icon: UserCheck, title: `${n.data.person} aceptó tu invitación`, detail: `Ya está en ${n.data.business}` }
        : { icon: UserX, title: `${n.data.person} rechazó tu invitación`, detail: n.data.business };
    case "cash_mismatch":
      return {
        icon: TriangleAlert,
        title: `Caja descuadrada en ${n.data.branch}`,
        detail: `Turno ${n.data.shift}: ${formatBs(n.data.difference)} de diferencia`,
        tone: "warning",
      };
    case "shift_closed": {
      const { branch, shift, person, difference } = n.data;
      const who = person ? `${person} lo cerró` : "Se cerró";
      return Number(difference) === 0
        ? { icon: CircleCheck, title: `Turno ${shift.toLowerCase()} cerrado en ${branch}`, detail: `${who}: la caja cuadró` }
        : { icon: TriangleAlert, title: `Turno ${shift.toLowerCase()} cerrado en ${branch}`, detail: `${who}: ${Number(difference) > 0 ? "sobran" : "faltan"} ${formatBs(Math.abs(Number(difference)))}`, tone: "warning" };
    }
    case "shift_reminder":
      return { icon: AlarmClock, title: `Turno ${n.data.shift.toLowerCase()} en ${n.data.branch}: abre en ${n.data.minutes === 60 ? "1 hora" : `${n.data.minutes} minutos`}`, detail: `Hora de abrir: ${n.data.start}` };
    case "shift_late":
      return { icon: TriangleAlert, title: `Turno ${n.data.shift.toLowerCase()} sin abrir en ${n.data.branch}`, detail: `Debía abrir a las ${n.data.start}`, tone: "warning" };
    case "shift_opened_late":
      return { icon: TriangleAlert, title: `Turno ${n.data.shift.toLowerCase()} abierto tarde en ${n.data.branch}`, detail: `${n.data.person ?? "Alguien"} lo abrió a las ${n.data.opened}, ${n.data.minutes} min después de las ${n.data.start}`, tone: "warning" };
    case "shift_opened_early":
      return { icon: Clock, title: `Turno ${n.data.shift.toLowerCase()} abierto antes en ${n.data.branch}`, detail: `${n.data.person ?? "Alguien"} lo abrió a las ${n.data.opened}, ${n.data.minutes} min antes de las ${n.data.start}` };
    case "extra_shift_request":
      return {
        icon: Clock,
        title: `${n.data.person} pide abrir el turno ${n.data.shift.toLowerCase()} fuera de horario`,
        detail: [
          `${n.data.branch} · a las ${n.data.at} (horario ${n.data.start} a ${n.data.end})`,
          n.data.reason && `«${n.data.reason}»`,
          n.pending && `Responde hasta las ${clock(n.expiresAt)}`,
        ]
          .filter(Boolean)
          .join(" · "),
        tone: n.pending ? "warning" : undefined,
      };
    case "extra_shift_answer":
      return n.data.accepted
        ? { icon: CircleCheck, title: `${n.data.person} aceptó tus horas extra`, detail: `Ya puedes abrir el turno ${n.data.shift.toLowerCase()} en ${n.data.branch}` }
        : { icon: CircleX, title: `${n.data.person} rechazó tus horas extra`, detail: `Turno ${n.data.shift.toLowerCase()} en ${n.data.branch}` };
    case "shift_closing":
      return { icon: AlarmClock, title: `Turno ${n.data.shift.toLowerCase()} en ${n.data.branch}: cierra en 5 minutos`, detail: `Hora de cerrar: ${n.data.end}. Cuenta la caja y ciérralo.` };
    case "shift_overdue":
      return { icon: TriangleAlert, title: `Turno ${n.data.shift.toLowerCase()} sin cerrar en ${n.data.branch}`, detail: `Debía cerrar a las ${n.data.end}${n.data.person ? ` · lo abrió ${n.data.person}` : ""}`, tone: "warning" };
    case "sale_voided":
      return { icon: CircleX, title: `${n.data.person} anuló tu venta de ${formatBs(Number(n.data.total))}`, detail: `${n.data.branch} · Ya no suma en la caja del turno`, tone: "warning" };
    case "category_request":
      return { icon: Tags, title: `${n.data.person} propone la categoría «${n.data.category}»`, detail: "Acéptala o recházala en Por pagar" };
    case "category_answer":
      return n.data.approved
        ? { icon: CircleCheck, title: `Quien es titular aceptó la categoría «${n.data.category}»`, detail: "Ya la puedes usar en Por pagar", tone: "success" }
        : { icon: CircleX, title: `Quien es titular no aceptó la categoría «${n.data.category}»`, detail: "Elige otra de la lista" };
    case "fixed_change_request":
      return { icon: Repeat, title: n.data.archived ? `Quien es titular quiere quitar el gasto fijo «${n.data.concept}»` : `Quien es titular quiere cambiar el gasto fijo «${n.data.concept}»`, detail: `${n.data.branch} · Acéptalo o recházalo en Por pagar` };
    case "fixed_change_answer":
      return n.data.approved
        ? { icon: CircleCheck, title: `Se aplicó el cambio a «${n.data.concept}»`, detail: `Lo aceptó todo el equipo de ${n.data.branch}`, tone: "success" }
        : { icon: CircleX, title: `${n.data.person} rechazó el cambio a «${n.data.concept}»`, detail: `${n.data.branch} · El gasto fijo quedó como estaba` };
    case "expense_added":
      return { icon: Wallet, title: `${n.data.person ?? "Alguien"} registró un gasto en ${n.data.branch}`, detail: `${n.data.concept ?? "Gasto"} · ${formatBs(Number(n.data.amount))}` };
    case "cash_withdrawal":
      return { icon: HandCoins, title: `${n.data.person ?? "Alguien"} registró un retiro en ${n.data.branch}`, detail: `${formatBs(Number(n.data.amount))}${n.data.concept ? ` · ${n.data.concept}` : ""}` };
    case "low_stock":
      return {
        icon: PackageMinus,
        title: `Stock bajo: ${n.data.product}`,
        detail: `Quedan ${n.data.stock} en ${n.data.branch} (mínimo ${n.data.minStock})`,
        tone: "warning",
      };
    case "shift_change":
      return {
        icon: ArrowLeftRight,
        title: `${n.data.person} cambió su turno`,
        detail: `${n.data.from ? `De ${n.data.from} a ${n.data.to}` : `Ahora en ${n.data.to}`} · ${n.data.branch}`,
      };
    case "plan_expiring":
      return {
        icon: CalendarClock,
        title: n.data.trial
          ? `Tu prueba del plan ${planName(n.data.plan)} en ${n.data.business} termina ${n.data.days === 1 ? "mañana" : `en ${n.data.days} días`}`
          : `Tu plan ${planName(n.data.plan)} de ${n.data.business} vence ${n.data.days === 1 ? "mañana" : `en ${n.data.days} días`}`,
        detail: n.data.trial ? "Paga el plan para seguir con stock, combos e historial completo" : "Renuévalo para no volver al plan Libreta",
        tone: "warning",
      };
    case "plan_expired":
      return {
        icon: CalendarClock,
        title: `${n.data.business} volvió al plan Libreta`,
        detail: n.data.trial ? `Terminó tu prueba del plan ${planName(n.data.plan)}. Tus datos siguen guardados` : `Venció el plan ${planName(n.data.plan)}. Tus datos siguen guardados`,
        tone: "warning",
      };
    case "reopen_request":
      return {
        icon: RotateCcw,
        title: `${n.data.person} pide reabrir el turno ${n.data.shift.toLowerCase()} ${dayOf(n.data.date)}`,
        detail: [n.data.branch, n.data.reason && `«${n.data.reason}»`].filter(Boolean).join(" · "),
        tone: n.pending ? "warning" : undefined,
      };
    case "app_release":
      return {
        icon: Sparkles,
        title: `Salió la versión ${n.data.version} de Caja Simple`,
        detail: n.data.count > 1 ? `${n.data.summary} Y ${n.data.count - 1} ${n.data.count === 2 ? "novedad más" : "novedades más"}` : n.data.summary,
      };
    case "ownership":
      return { icon: Crown, title: `Ahora eres titular de ${n.data.business}`, detail: `${n.data.person} te pasó el negocio` };
    case "reopen_sent":
      return {
        icon: n.pending ? Hourglass : RotateCcw,
        title: `Pediste reabrir el turno ${n.data.shift.toLowerCase()} ${dayOf(n.data.date)}`,
        detail: `${n.data.branch} · ${n.pending ? `Esperando respuesta de ${n.data.owner}` : "Ya respondieron tu pedido"}`,
      };
    case "join_request":
      return {
        icon: UserPlus,
        title: `${n.data.person} pide unirse a ${n.data.business}`,
        detail: [n.data.branch, n.data.message && `«${n.data.message}»`].filter(Boolean).join(" · "),
        tone: n.pending ? "warning" : undefined,
      };
    case "join_answer":
      return n.data.accepted
        ? { icon: UserCheck, title: `Ya eres parte de ${n.data.business}`, detail: `${n.data.person} aceptó tu pedido para unirte` }
        : { icon: UserX, title: `${n.data.business} no aceptó tu pedido`, detail: `${n.data.person} rechazó tu pedido para unirte` };
    case "stock_request":
      return {
        icon: PackagePlus,
        title: `${n.data.person} pide sumar ${n.data.qty} de ${n.data.product}`,
        detail: [n.data.branch, n.data.reason && `«${n.data.reason}»`].filter(Boolean).join(" · "),
        tone: n.pending ? "warning" : undefined,
      };
    case "stock_delivery":
      return {
        icon: Truck,
        title: `${n.data.person} te envió ${n.data.qty} de ${n.data.product}`,
        detail: [n.data.branch, n.data.reason && `«${n.data.reason}»`, n.pending && "Confirma cuánto llegó"].filter(Boolean).join(" · "),
        tone: n.pending ? "warning" : undefined,
      };
    case "stock_received": {
      const note = n.data.note ? ` · «${n.data.note}»` : "";
      return n.data.received === n.data.qty
        ? { icon: PackageCheck, title: `${n.data.person} recibió ${n.data.qty} de ${n.data.product}`, detail: `${n.data.branch}: el stock ya subió${note}` }
        : {
            icon: PackageX,
            title: n.data.received === 0 ? `A ${n.data.branch} no le llegó ${n.data.product}` : `${n.data.person} recibió ${n.data.received} de ${n.data.qty} ${n.data.product}`,
            detail: (n.data.received === 0 ? `${n.data.person} avisó que no llegó nada: el stock no cambió` : `${n.data.branch}: faltaron ${n.data.qty - n.data.received}; el stock subió ${n.data.received}`) + note,
            tone: "warning",
          };
    }
    case "ai_ideas_ready":
      return { icon: Lightbulb, title: `Tus ideas para vender más están listas`, detail: `${n.data.count} ${n.data.count === 1 ? "idea" : "ideas"} para ${n.data.business}` };
    case "wa_handoff":
      return { icon: MessageCircle, title: `${n.data.customer} quiere hablar contigo por WhatsApp`, detail: n.data.reason ? `«${n.data.reason}» · El asistente dejó de responderle` : "El asistente dejó de responderle" };
    case "stock_move": {
      const d = n.data;
      const n2 = Math.abs(d.qty);
      // «Sumaste 5 de Leche» / «Ana restó 3 de Leche (merma)» / «Ana ajustó Leche: −2».
      const [verb, icon] =
        d.kind === "entrada"
          ? [d.pending ? (d.self ? "Enviaste" : "envió") : d.self ? "Sumaste" : "sumó", PackagePlus]
          : d.kind === "merma"
            ? [d.self ? "Restaste" : "restó", PackageMinus]
            : [d.self ? "Ajustaste" : "ajustó", ClipboardCheck];
      const what = d.kind === "ajuste" ? `${d.product}: ${d.qty > 0 ? "+" : "−"}${n2}` : `${n2} de ${d.product}${d.kind === "merma" ? ` (${d.loss ?? "merma"})` : ""}`;
      return {
        icon,
        title: d.self ? `${verb} ${what}` : `${d.person} ${verb} ${what}`,
        detail: [d.branch, d.reason && `«${d.reason}»`, d.pending && "La sucursal confirma cuánto llegó"].filter(Boolean).join(" · "),
      };
    }
    case "stock_answer":
      return n.data.accepted
        ? { icon: PackagePlus, title: `${n.data.person} aceptó tu entrada de ${n.data.qty} ${n.data.product}`, detail: `${n.data.branch}: el stock ya subió` }
        : { icon: CircleX, title: `${n.data.person} rechazó tu entrada de ${n.data.qty} ${n.data.product}`, detail: `${n.data.branch}: el stock no cambió` };
    case "reopen_answer":
      return n.data.accepted
        ? { icon: RotateCcw, title: `${n.data.person} reabrió tu turno ${n.data.shift.toLowerCase()}`, detail: `${n.data.branch}: ya puedes seguir vendiendo y ciérralo de nuevo al terminar` }
        : { icon: CircleX, title: `${n.data.person} no reabrió tu turno ${n.data.shift.toLowerCase()}`, detail: `${n.data.branch}: el turno ${dayOf(n.data.date)} sigue cerrado` };
  }
}
