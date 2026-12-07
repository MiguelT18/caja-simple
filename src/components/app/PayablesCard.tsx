import { actions } from "astro:actions";
import { Archive, Crown, CalendarDays, CircleAlert, CircleCheck, Clock, Ellipsis, Pencil, Plus, Repeat, UserRound, X } from "lucide-react";
import { useState, type ReactNode } from "react";
import type { FixedChange, FixedExpense, Payable, Payer } from "@/data/payables";
import { shortDate } from "@/lib/dates";
import { formatBs } from "@/lib/format";
import { dueState, frequencyLabel, type Frequency } from "@/lib/payables";
import { Button } from "@/components/ui/button";
import { DialogFooter } from "@/components/ui/dialog";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { confirmDialog, toast } from "@/scripts/dialogs";
import { refreshRegions } from "@/scripts/refresh";
import { AppDialog } from "./AppDialog";
import DatePicker from "./DatePicker";
import { SelectMenu } from "./SelectMenu";
import { Field, MoneyInput, safeAction, useActionForm } from "./products/form";

const ICON = { size: 16, strokeWidth: 1.75, "aria-hidden": true } as const;
const DUE_ICON = { late: CircleAlert, soon: Clock, later: CalendarDays, none: CalendarDays };
const DUE_CLASS = { late: "text-[var(--color-expense)] font-semibold", soon: "text-[var(--color-warning)] font-semibold", later: "text-muted-foreground", none: "text-muted-foreground" };
/** Arte cuadrado de la fila: el ícono del vencimiento sobre el `-soft` de su tono (el estado también va escrito). */
const DUE_ART = {
  late: "bg-[var(--color-expense-soft)] text-[var(--color-expense)]",
  soon: "bg-[var(--color-warning-soft)] text-[var(--color-warning)]",
  later: "bg-[var(--color-surface-hover)] text-muted-foreground",
  none: "bg-[var(--color-surface-hover)] text-muted-foreground",
};
type Tone = keyof typeof DUE_ART;
/** Lo pendiente, por urgencia (el orden de cada grupo ya viene de `payableOrder`). */
const GROUPS: { key: string; label: string; tones: Tone[] }[] = [
  { key: "late", label: "Vencido", tones: ["late"] },
  { key: "soon", label: "Esta semana", tones: ["soon"] },
  { key: "later", label: "Más adelante", tones: ["later", "none"] },
];
/** Fila de lista «tipo canción»: sin borde, hover redondeado. */
const ROW = "-mx-2 flex flex-wrap items-center gap-x-3 gap-y-2 rounded-md px-2 py-2.5 hover:bg-[var(--color-surface-hover)]";

function Art({ className, children }: { className: string; children: ReactNode }) {
  return <span className={`grid size-10 shrink-0 place-items-center rounded-[0.375rem] ${className}`}>{children}</span>;
}

function EmptyRow({ icon: Icon, tone, title, text }: { icon: typeof Repeat; tone: string; title: string; text: string }) {
  return (
    <div className="flex items-center gap-3 py-1">
      <Art className={tone}>
        <Icon size={18} strokeWidth={1.75} aria-hidden="true" />
      </Art>
      <p className="m-0 grid gap-0.5">
        <span className="font-bold">{title}</span>
        <span className="text-sm text-muted-foreground">{text}</span>
      </p>
    </div>
  );
}

type Staff = { id: string; name: string };

type Dialog =
  | { kind: "pay"; item: Payable }
  | { kind: "edit"; item: Payable; payerOnly?: boolean }
  | { kind: "pocket"; item: Payable }
  | { kind: "new" }
  | { kind: "fixed"; item?: FixedExpense }
  | null;

/**
 * Lo que falta pagar en una sucursal y, para la dueña, sus gastos fijos. Se paga de la caja (con el turno abierto
 * de quien trabaja aquí) o fuera de ella. Al pagar, el gasto queda con el día que tocaba (la base lo pone).
 */
export default function PayablesCard({
  branchId,
  title = "Por pagar",
  pending,
  fixed,
  today,
  userId,
  isOwner,
  cashShift,
  categories = [],
  settled = [],
  staff = [],
  myEmployeeId = null,
  changes = [],
  needsApproval = false,
}: {
  branchId: string;
  title?: string;
  pending: Payable[];
  /** Solo la dueña los ve (RLS); vacío para el resto. */
  fixed: FixedExpense[];
  today: string;
  userId: string;
  isOwner: boolean;
  /** El turno abierto de quien trabaja aquí: habilita «De la caja». */
  cashShift: { id: string; name: string } | null;
  /** Categorías para elegir: las de siempre y las aceptadas del negocio (payableCategories). */
  categories?: string[];
  /** Cambios a gastos fijos que esperan que los acepte la sucursal. */
  changes?: FixedChange[];
  /** Hay gente en la sucursal que acepta los cambios a los gastos fijos (sin nadie, se aplican al momento). */
  needsApproval?: boolean;
  /** Saldados en el rango: la lista «Saldados», plegada. */
  settled?: Payable[];
  /** Fichas de la sucursal: «Sueldo de» en los gastos fijos y el nombre en cada sueldo. */
  staff?: Staff[];
  /** La ficha de quien mira, si trabaja aquí: su sueldo lo confirma ella («Me pagaron»). */
  myEmployeeId?: string | null;
}) {
  const staffName = (id: string | null) => staff.find((e) => e.id === id)?.name;
  const [dialog, setDialog] = useState<Dialog>(null);
  const close = () => setDialog(null);
  const total = pending.reduce((s, p) => s + p.balance, 0);
  const late = pending.filter((p) => dueState(p.dueOn, today).tone === "late").length;

  async function cancel(p: Payable) {
    const ok = await confirmDialog(
      p.paid > 0 ? `Lo pagado (${formatBs(p.paid)}) queda registrado; el resto deja de deberse.` : `«${p.concept}» deja de aparecer como pendiente.`,
      { title: "¿Cancelar el pendiente?", confirmLabel: "Cancelar pendiente", danger: true },
    );
    if (!ok) return;
    const { error } = await safeAction(() => actions.cancelPendingExpense({ pendingId: p.id }));
    if (error) return toast(error.message, "error");
    toast("Pendiente cancelado.", "success");
    await refreshRegions();
  }

  async function archive(f: FixedExpense) {
    const ok = await confirmDialog(`«${f.concept}» deja de generar pendientes. Lo que ya se debe sigue a la vista.${needsApproval ? " Se quita cuando lo acepte la gente de la sucursal." : ""}`, {
      title: "¿Quitar el gasto fijo?",
      confirmLabel: "Quitar gasto fijo",
      danger: true,
    });
    if (!ok) return;
    const { data, error } = await safeAction(() => actions.archiveFixedExpense({ fixedId: f.id }));
    if (error) return toast(error.message, "error");
    toast(data?.status === "pendiente" ? "Se quita cuando lo acepte la gente de la sucursal." : "Gasto fijo quitado.", "success");
    await refreshRegions();
  }

  // Gastos fijos por categoría: los sueldos van juntos en «Sueldos»; el resto, en la que eligió la dueña.
  const fixedGroups = [...Map.groupBy(fixed, (f) => (f.employeeId ? "Sueldos" : f.category)).entries()]
    .sort(([a], [b]) => (a === "Sueldos" ? -1 : b === "Sueldos" ? 1 : a.localeCompare(b, "es")))
    .map(([category, items]) => ({ category, items }));
  const periodsOf = (f: FixedExpense) => pending.filter((p) => p.fixedId === f.id).sort((a, b) => a.owedOn.localeCompare(b.owedOn));

  const groups = GROUPS.map((g) => ({ ...g, items: pending.filter((p) => g.tones.includes(dueState(p.dueOn, today).tone)) })).filter((g) => g.items.length > 0);

  return (
    <div className={`@container grid items-start gap-4 ${isOwner ? "@4xl:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]" : ""}`}>
      <section className="card grid gap-4 p-5 max-[480px]:p-4" aria-labelledby={`payables-${branchId}`}>
        <div className="flex flex-wrap items-start justify-between gap-x-4 gap-y-3">
          <div className="grid gap-1">
            <h2 id={`payables-${branchId}`} className="card-title m-0">
              {title}
            </h2>
            {pending.length > 0 && (
              <p className="m-0 flex flex-wrap items-baseline gap-x-2">
                <span className="num text-[length:var(--text-2xl)] leading-[var(--text-2xl-lh)] font-extrabold tracking-[-0.02em]">{formatBs(total)}</span>
                <span className="text-sm text-muted-foreground">
                  en {pending.length === 1 ? "1 pago" : `${pending.length} pagos`}
                  {late > 0 && (
                    <span className="font-semibold text-[var(--color-expense)]">{` · ${late === 1 ? "1 vencido" : `${late} vencidos`}`}</span>
                  )}
                </span>
              </p>
            )}
          </div>
          <Button type="button" variant="outline" size="sm" onClick={() => setDialog({ kind: "new" })}>
            <Plus />
            Anotar pendiente
          </Button>
        </div>

        {pending.length === 0 && (
          <EmptyRow icon={CircleCheck} tone="bg-[var(--color-income-soft)] text-[var(--color-income)]" title="Todo al día" text="No hay pagos pendientes en esta sucursal." />
        )}

        {groups.map((g) => (
          <div key={g.key} className="grid gap-1">
            <h3 className="m-0 flex items-baseline justify-between gap-3 border-b border-[var(--color-border)] pb-1.5 text-sm font-semibold text-muted-foreground">
              <span>
                {g.label} <span className="font-normal">({g.items.length})</span>
              </span>
              <span className="num">{formatBs(g.items.reduce((s, p) => s + p.balance, 0))}</span>
            </h3>
            <ul className="m-0 grid list-none p-0">
              {g.items.map((p) => {
                const due = dueState(p.dueOn, today);
                const DueIcon = DUE_ICON[due.tone];
                // Lo que anotó otra persona (o un reembolso) solo lo corrige o cancela ella; lo de un gasto fijo, la dueña.
                const mine = p.createdById === null ? isOwner : p.createdById === userId;
                const canCancel = mine;
                return (
                  <li key={p.id} className={ROW}>
                    <Art className={DUE_ART[due.tone]}>
                      <DueIcon size={18} strokeWidth={1.75} aria-hidden="true" />
                    </Art>
                    <div className="grid min-w-0 flex-1 basis-48 gap-0.5">
                      <span className="inline-flex flex-wrap items-center gap-1.5 font-bold [overflow-wrap:anywhere]">
                        {p.concept}
                        {p.fixed && (
                          <span className="chip chip-neutral">
                            <Repeat size={12} strokeWidth={1.75} aria-hidden="true" />
                            Fijo
                          </span>
                        )}
                        {p.employeeId && (staffName(p.employeeId) || p.reimbursement) && (
                          <span className="chip chip-info">
                            <UserRound size={12} strokeWidth={1.75} aria-hidden="true" />
                            {p.reimbursement
                              ? p.employeeId === myEmployeeId
                                ? "Te lo deben"
                                : staffName(p.employeeId)
                                  ? `Reembolso a ${staffName(p.employeeId)}`
                                  : "Reembolso"
                              : p.employeeId === myEmployeeId
                                ? "Tu sueldo"
                                : staffName(p.employeeId)}
                          </span>
                        )}
                        {p.payer === "dueña" && !p.reimbursement && (
                          <span className="chip chip-neutral">
                            <Crown size={12} strokeWidth={1.75} aria-hidden="true" />
                            Lo paga quien es titular
                          </span>
                        )}
                      </span>
                      <span className="flex flex-wrap items-center gap-x-2 text-sm">
                        <span className={DUE_CLASS[due.tone]}>{due.label}</span>
                        <span className="text-muted-foreground">· tocaba el {shortDate(p.owedOn)}</span>
                      </span>
                    </div>
                    <div className="ml-auto flex items-center gap-2">
                      <span className="grid text-right">
                        <span className="num text-[length:var(--text-lg)] leading-[var(--text-lg-lh)] font-extrabold">{formatBs(p.balance)}</span>
                        {p.paid > 0 && <span className="num text-xs text-muted-foreground">pagado {formatBs(p.paid)} de {formatBs(p.amount)}</span>}
                      </span>
                      {/* Pagó de su bolsillo: queda pagado fuera de la caja y la dueña le debe el reembolso. */}
                      {!isOwner && myEmployeeId && p.payer === "sucursal" && !p.employeeId && (
                        <Button type="button" size="sm" variant="outline" onClick={() => setDialog({ kind: "pocket", item: p })}>
                          Lo pagué yo
                        </Button>
                      )}
                      {(isOwner || p.employeeId === myEmployeeId || (cashShift && p.payer === "sucursal")) && (
                        <Button type="button" size="sm" onClick={() => setDialog({ kind: "pay", item: p })}>
                          {p.employeeId && p.employeeId === myEmployeeId ? "Me pagaron" : isOwner ? "Pagar" : "Saldar"}
                        </Button>
                      )}
                      {(mine || (isOwner && !p.reimbursement)) && (
                        // modal={false}: el menú abre un diálogo; así Radix no deja la página bloqueada al cerrarlo.
                        <DropdownMenu modal={false}>
                          <DropdownMenuTrigger asChild>
                            <Button variant="ghost" size="icon-sm" aria-label={`Opciones de ${p.concept}`}>
                              <Ellipsis />
                            </Button>
                          </DropdownMenuTrigger>
                          <DropdownMenuContent align="end">
                            {mine ? (
                              <DropdownMenuItem onSelect={() => setDialog({ kind: "edit", item: p })}>
                                <Pencil />
                                Corregir monto o vencimiento
                              </DropdownMenuItem>
                            ) : (
                              // Anotado por otra persona: la dueña solo decide quién lo paga.
                              <DropdownMenuItem onSelect={() => setDialog({ kind: "edit", item: p, payerOnly: true })}>
                                <Pencil />
                                Cambiar quién lo paga
                              </DropdownMenuItem>
                            )}
                            {canCancel && (
                              <DropdownMenuItem variant="destructive" onSelect={() => cancel(p)}>
                                <X />
                                Cancelar pendiente
                              </DropdownMenuItem>
                            )}
                          </DropdownMenuContent>
                        </DropdownMenu>
                      )}
                    </div>
                  </li>
                );
              })}
            </ul>
          </div>
        ))}

        {settled.length > 0 && (
          <details className="group border-t border-[var(--color-border)] pt-2">
            <summary className="flex min-h-11 cursor-pointer items-center gap-2 text-sm font-semibold">
              <CircleCheck {...ICON} />
              Saldados ({settled.length}) · <span className="num">{formatBs(settled.reduce((s, p) => s + p.amount, 0))}</span>
            </summary>
            <ul className="m-0 grid list-none p-0">
              {settled.map((p) => (
                <li key={p.id} className="-mx-2 flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1 rounded-md px-2 py-2.5 text-sm hover:bg-[var(--color-surface-hover)]">
                  <span className="min-w-0 [overflow-wrap:anywhere]">
                    <span className="font-semibold">{p.concept}</span>
                    <span className="text-muted-foreground"> · tocaba el {shortDate(p.owedOn)}</span>
                  </span>
                  <span className="num">{formatBs(p.amount)}</span>
                </li>
              ))}
            </ul>
          </details>
        )}
      </section>

      {isOwner && (
        <section className="card grid gap-4 p-5 max-[480px]:p-4" aria-labelledby={`fixed-${branchId}`}>
          <div className="flex flex-wrap items-start justify-between gap-x-4 gap-y-3">
            <div className="grid gap-1">
              <h2 id={`fixed-${branchId}`} className="card-title m-0">
                Gastos fijos
              </h2>
              {fixed.length > 0 && <p className="m-0 text-sm text-muted-foreground">{fixed.length === 1 ? "1 gasto que se repite" : `${fixed.length} gastos que se repiten`}</p>}
            </div>
            <Button type="button" variant="outline" size="sm" onClick={() => setDialog({ kind: "fixed" })}>
              <Plus />
              Agregar gasto fijo
            </Button>
          </div>
          {fixed.length === 0 ? (
            <EmptyRow icon={Repeat} tone="border border-dashed border-[var(--color-border-strong)] text-muted-foreground" title="Alquiler, sueldos, luz, agua…" text="Cada período se suma solo a Por pagar." />
          ) : (
            fixedGroups.map((g) => (
              <div key={g.category} className="grid gap-1">
                <h3 className="m-0 flex items-baseline justify-between gap-3 border-b border-[var(--color-border)] pb-1.5 text-sm font-semibold text-muted-foreground">
                  <span>
                    {g.category} <span className="font-normal">({g.items.length})</span>
                  </span>
                  <span className="num">{formatBs(g.items.reduce((s, f) => s + f.amount, 0))}</span>
                </h3>
                <ul className="m-0 grid list-none p-0">
                  {g.items.map((f) => {
                    const FixedIcon = f.employeeId ? UserRound : Repeat;
                    const periods = periodsOf(f);
                    return (
                      <li key={f.id} className="grid gap-1">
                        <div className={ROW}>
                          <Art className="bg-[var(--color-surface-hover)] text-muted-foreground">
                            <FixedIcon size={18} strokeWidth={1.75} aria-hidden="true" />
                          </Art>
                          <div className="grid min-w-0 flex-1 basis-40 gap-0.5">
                            <span className="inline-flex flex-wrap items-center gap-1.5 font-bold [overflow-wrap:anywhere]">
                              {f.concept}
                              <span className="chip chip-neutral">{frequencyLabel[f.frequency]}</span>
                              {changes.some((c) => c.fixedId === f.id) && (
                                <span className="chip chip-warning">
                                  <Clock size={12} strokeWidth={1.75} aria-hidden="true" />
                                  Cambio por aceptar
                                </span>
                              )}
                            </span>
                            <span className="text-sm text-muted-foreground">
                              {periods.length > 0 ? (
                                <span className="font-semibold text-[var(--color-warning)]">
                                  {periods.length === 1 ? "1 sin pagar" : `${periods.length} sin pagar`} · {formatBs(periods.reduce((s, p) => s + p.balance, 0))}
                                </span>
                              ) : (
                                "Al día"
                              )}
                              {` · próximo el ${shortDate(f.next)}`}
                              {f.employeeId && staffName(f.employeeId) && ` · sueldo de ${staffName(f.employeeId)}`}
                            </span>
                          </div>
                          <span className="ml-auto num font-bold">{formatBs(f.amount)}</span>
                          <DropdownMenu modal={false}>
                            <DropdownMenuTrigger asChild>
                              <Button variant="ghost" size="icon-sm" aria-label={`Opciones de ${f.concept}`}>
                                <Ellipsis />
                              </Button>
                            </DropdownMenuTrigger>
                            <DropdownMenuContent align="end">
                              <DropdownMenuItem onSelect={() => setDialog({ kind: "fixed", item: f })}>
                                <Pencil />
                                Editar
                              </DropdownMenuItem>
                              <DropdownMenuItem variant="destructive" onSelect={() => archive(f)}>
                                <Archive />
                                Quitar
                              </DropdownMenuItem>
                            </DropdownMenuContent>
                          </DropdownMenu>
                        </div>
                        {periods.length > 0 && (
                          <ul className="m-0 mb-1 ml-[3.25rem] grid list-none gap-0.5 p-0" aria-label={`Períodos sin pagar de ${f.concept}`}>
                            {periods.map((p) => (
                              <li key={p.id}>
                                {/* Marcar abre el pago: ahí se elige si sale de la caja o de fuera, y si es todo o una parte. */}
                                <label className="flex min-h-11 cursor-pointer items-center gap-2.5 rounded-md px-2 text-sm hover:bg-[var(--color-surface-hover)]">
                                  <input
                                    type="checkbox"
                                    className="size-5"
                                    checked={false}
                                    onChange={() => setDialog({ kind: "pay", item: p })}
                                    aria-label={`Marcar como pagado: ${f.concept}, tocaba el ${shortDate(p.owedOn)}, ${formatBs(p.balance)}`}
                                  />
                                  <span className="flex-1">Tocaba el {shortDate(p.owedOn)}</span>
                                  <span className="num">{formatBs(p.balance)}</span>
                                </label>
                              </li>
                            ))}
                          </ul>
                        )}
                      </li>
                    );
                  })}
                </ul>
              </div>
            ))
          )}
        </section>
      )}

      {dialog?.kind === "pay" && (
        <PayDialog key={dialog.item.id} item={dialog.item} cashShift={cashShift} isOwner={isOwner} ownSalary={!!dialog.item.employeeId && dialog.item.employeeId === myEmployeeId} onClose={close} />
      )}
      {dialog?.kind === "edit" && <EditDialog key={dialog.item.id} item={dialog.item} isOwner={isOwner} payerOnly={dialog.payerOnly} onClose={close} />}
      {dialog?.kind === "new" && <NewDialog branchId={branchId} isOwner={isOwner} categories={categories} onClose={close} />}
      {dialog?.kind === "pocket" && <PocketDialog key={dialog.item.id} item={dialog.item} onClose={close} />}
      {dialog?.kind === "fixed" && <FixedDialog branchId={branchId} item={dialog.item} today={today} staff={staff} categories={categories} needsApproval={needsApproval} onClose={close} />}
    </div>
  );
}

function ErrorNotice({ message }: { message: string }) {
  return message ? (
    <p className="notice notice-error m-0" role="alert">
      {message}
    </p>
  ) : null;
}

function Footer({ onClose, busy, submitProps, label }: { onClose: () => void; busy: boolean; submitProps: object; label: string }) {
  return (
    <DialogFooter>
      <Button type="button" variant="outline" onClick={onClose}>
        Cancelar
      </Button>
      <Button type="submit" {...submitProps}>
        {busy ? "Guardando…" : label}
      </Button>
    </DialogFooter>
  );
}

/**
 * Pagar todo o una parte (la dueña). Quien trabaja aquí salda completo y de la caja; su propio sueldo
 * también lo confirma si se lo pagó la dueña. La base exige lo mismo. El id del pago nace al abrir.
 */
function PayDialog({
  item,
  cashShift,
  isOwner,
  ownSalary,
  onClose,
}: {
  item: Payable;
  cashShift: { id: string; name: string } | null;
  isOwner: boolean;
  ownSalary: boolean;
  onClose: () => void;
}) {
  const [paymentId] = useState(() => crypto.randomUUID());
  const outsideAllowed = isOwner || ownSalary;
  const [from, setFrom] = useState<"caja" | "fuera">(cashShift ? "caja" : "fuera");
  const save = useActionForm(
    (form) => actions.payPendingExpense(form) as never,
    onClose,
    (form) => (Number(form.get("amount")) < item.balance ? "Pago parcial registrado." : `«${item.concept}» quedó saldado.`),
  );
  const sources = [
    ...(cashShift ? [{ value: "caja" as const, label: `De la caja del turno ${cashShift.name.toLowerCase()}`, hint: "Resta del efectivo esperado de hoy." }] : []),
    ...(outsideAllowed
      ? [
          ownSalary && !isOwner
            ? { value: "fuera" as const, label: "Me pagaron por fuera", hint: "No sale de la caja: no toca ningún turno." }
            : { value: "fuera" as const, label: "Fuera de la caja", hint: "Plata de quien es titular o del banco: no toca ningún turno." },
        ]
      : []),
  ];
  return (
    <AppDialog title={ownSalary ? `Confirmar ${item.concept}` : `${isOwner ? "Pagar" : "Saldar"} ${item.concept}`} description={`Queda registrado con el día que tocaba: ${shortDate(item.owedOn)}.`} onClose={onClose}>
      <form className="grid min-w-0 gap-4" onSubmit={save.onSubmit} noValidate>
        <input type="hidden" name="paymentId" value={paymentId} />
        <input type="hidden" name="pendingId" value={item.id} />
        {from === "caja" && cashShift && <input type="hidden" name="shiftId" value={cashShift.id} />}
        {isOwner ? (
          <Field id="pay-amount" label="Monto" error={save.errors.amount} hint={`Falta ${formatBs(item.balance)}. Puedes pagar una parte.`}>
            <MoneyInput id="pay-amount" name="amount" min="0.01" max={item.balance} defaultValue={item.balance} required />
          </Field>
        ) : (
          <>
            {/* Se salda completo: el monto no se edita. */}
            <input type="hidden" name="amount" value={item.balance} />
            <p className="m-0 grid gap-0.5">
              <span className="text-sm text-muted-foreground">Monto</span>
              <span className="num text-xl font-bold">{formatBs(item.balance)}</span>
            </p>
          </>
        )}
        <fieldset className="grid gap-1">
          <legend className="mb-1 text-sm font-semibold">De dónde sale la plata</legend>
          {sources.map((s) => (
            <label key={s.value} className="flex min-h-11 cursor-pointer items-start gap-3 py-1 text-sm">
              <input type="radio" name="from" value={s.value} checked={from === s.value} onChange={() => setFrom(s.value)} className="mt-0.5 size-5 shrink-0" />
              <span className="grid gap-0.5">
                <span className="font-semibold">{s.label}</span>
                <span className="text-muted-foreground">{s.hint}</span>
              </span>
            </label>
          ))}
          {!cashShift && <p className="field-hint">Para pagar de la caja, hazlo desde Gastos de la sucursal con tu turno abierto.</p>}
          {sources.length === 0 && <p className="field-error">Abre tu turno para saldarlo de la caja.</p>}
          {save.errors.from && <p className="field-error">{save.errors.from}</p>}
        </fieldset>
        <ErrorNotice message={save.message} />
        <Footer onClose={onClose} busy={save.busy} submitProps={save.submitProps} label={ownSalary ? "Confirmar pago" : isOwner ? "Registrar pago" : "Saldar"} />
      </form>
    </AppDialog>
  );
}

/** Quién paga (solo la dueña lo ve): la sucursal, de la caja, o solo ella. */
function PayerField({ id, defaultValue = "sucursal" }: { id: string; defaultValue?: Payer }) {
  return (
    <Field id={id} label="Quién lo paga" hint="«Solo yo»: en la sucursal se ve, pero no lo pueden saldar.">
      <SelectMenu
        id={id}
        name="payer"
        defaultValue={defaultValue}
        keepOrder
        searchable={false}
        options={[
          { value: "sucursal", label: "La sucursal (de la caja)" },
          { value: "dueña", label: "Solo yo" },
        ]}
      />
    </Field>
  );
}

/** Pago de bolsillo (quien trabaja aquí): todo o una parte. Lo que puso queda como reembolso que le paga la dueña. */
function PocketDialog({ item, onClose }: { item: Payable; onClose: () => void }) {
  const [paymentId] = useState(() => crypto.randomUUID());
  const save = useActionForm(
    (form) => actions.payFromPocket(form) as never,
    onClose,
    (form) => `Listo: quedó un reembolso de ${formatBs(Number(form.get("amount")))} a tu nombre.`,
  );
  return (
    <AppDialog
      title={`Pagaste ${item.concept}`}
      description="Con tu plata, no de la caja. Queda pagado y aparte, en Por pagar, el reembolso que te debe quien es titular."
      onClose={onClose}
    >
      <form className="grid min-w-0 gap-4" onSubmit={save.onSubmit} noValidate>
        <input type="hidden" name="paymentId" value={paymentId} />
        <input type="hidden" name="pendingId" value={item.id} />
        <Field id="pocket-amount" label="Cuánto pagaste" error={save.errors.amount} hint={`Falta ${formatBs(item.balance)}. Puede ser una parte.`}>
          <MoneyInput id="pocket-amount" name="amount" min="0.01" max={item.balance} defaultValue={item.balance} required />
        </Field>
        <ErrorNotice message={save.message} />
        <Footer onClose={onClose} busy={save.busy} submitProps={save.submitProps} label="Guardar pago" />
      </form>
    </AppDialog>
  );
}

function EditDialog({ item, isOwner, payerOnly = false, onClose }: { item: Payable; isOwner: boolean; payerOnly?: boolean; onClose: () => void }) {
  const save = useActionForm((form) => actions.updatePendingExpense(form) as never, onClose, "Pendiente actualizado.");
  return (
    <AppDialog
      title={payerOnly ? `Quién paga ${item.concept}` : `Corregir ${item.concept}`}
      description={payerOnly ? "Lo anotó otra persona: el monto y el vencimiento solo los corrige ella." : `Tocaba el ${shortDate(item.owedOn)}.`}
      onClose={onClose}
    >
      <form className="grid min-w-0 gap-4" onSubmit={save.onSubmit} noValidate>
        <input type="hidden" name="pendingId" value={item.id} />
        {payerOnly ? (
          <>
            <input type="hidden" name="amount" value={item.amount} />
            <input type="hidden" name="dueOn" value={item.dueOn ?? ""} />
          </>
        ) : (
          <>
        <Field id="edit-pending-amount" label="Monto" error={save.errors.amount} hint={item.paid > 0 ? `Ya se pagó ${formatBs(item.paid)}.` : "Si la factura llegó distinta."}>
          <MoneyInput id="edit-pending-amount" name="amount" min="0.01" defaultValue={item.amount} required />
        </Field>
        <Field id="edit-pending-due" label="Vence el (opcional)" error={save.errors.dueOn}>
          <DatePicker id="edit-pending-due" name="dueOn" min={item.owedOn} defaultValue={item.dueOn ?? ""} placeholder="Sin vencimiento" clearable />
        </Field>
          </>
        )}
        {isOwner && !item.reimbursement && <PayerField id="edit-pending-payer" defaultValue={item.payer} />}
        <ErrorNotice message={save.message} />
        <Footer onClose={onClose} busy={save.busy} submitProps={save.submitProps} label="Guardar cambios" />
      </form>
    </AppDialog>
  );
}

function NewDialog({ branchId, isOwner, categories, onClose }: { branchId: string; isOwner: boolean; categories: string[]; onClose: () => void }) {
  const [pendingId] = useState(() => crypto.randomUUID());
  const save = useActionForm((form) => actions.createPendingExpense(form) as never, onClose, "Pendiente anotado.");
  return (
    <AppDialog title="Anotar pendiente" description="Un gasto que hoy no se pudo pagar. Cuando se pague, quedará registrado con la fecha de hoy." onClose={onClose}>
      <form className="grid min-w-0 gap-4" onSubmit={save.onSubmit} noValidate>
        <input type="hidden" name="pendingId" value={pendingId} />
        <input type="hidden" name="branchId" value={branchId} />
        <Field id="new-pending-concept" label="Concepto" error={save.errors.concept}>
          <input id="new-pending-concept" name="concept" className="input" placeholder="Ej.: Pago al proveedor de leche" maxLength={120} required />
        </Field>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field id="new-pending-category" label="Categoría" error={save.errors.category} hint="¿Falta una? Créala en Categorías, más abajo.">
            <CategorySelect id="new-pending-category" categories={categories} />
          </Field>
          <Field id="new-pending-amount" label="Monto" error={save.errors.amount}>
            <MoneyInput id="new-pending-amount" name="amount" min="0.01" required />
          </Field>
        </div>
        <Field id="new-pending-due" label="Vence el (opcional)" error={save.errors.dueOn} hint="Déjalo vacío si puede esperar.">
          <DatePicker id="new-pending-due" name="dueOn" placeholder="Sin vencimiento" clearable />
        </Field>
        {isOwner && <PayerField id="new-pending-payer" />}
        <ErrorNotice message={save.message} />
        <Footer onClose={onClose} busy={save.busy} submitProps={save.submitProps} label="Anotar pendiente" />
      </form>
    </AppDialog>
  );
}

function FixedDialog({
  branchId,
  item,
  today,
  staff,
  categories,
  needsApproval,
  onClose,
}: {
  branchId: string;
  item?: FixedExpense;
  today: string;
  staff: Staff[];
  categories: string[];
  needsApproval: boolean;
  onClose: () => void;
}) {
  const [fixedId] = useState(() => item?.id ?? crypto.randomUUID());
  const save = useActionForm(
    (form) => (item ? actions.updateFixedExpense(form) : actions.createFixedExpense(form)) as never,
    onClose,
    item ? (needsApproval ? "Cambio enviado: se aplica cuando lo acepte la gente de la sucursal." : "Gasto fijo actualizado.") : "Gasto fijo agregado.",
  );
  return (
    <AppDialog
      title={item ? `Editar ${item.concept}` : "Agregar gasto fijo"}
      description={
        item
          ? `Cambia los próximos períodos; lo que ya se debe queda como está.${needsApproval ? " Se aplica cuando lo acepte toda la gente de la sucursal." : ""}`
          : "Cada período aparece solo en Por pagar, con el monto habitual."
      }
      onClose={onClose}
    >
      <form className="grid min-w-0 gap-4" onSubmit={save.onSubmit} noValidate>
        <input type="hidden" name="fixedId" value={fixedId} />
        {!item && <input type="hidden" name="branchId" value={branchId} />}
        <Field id="fixed-concept" label="Concepto" error={save.errors.concept}>
          <input id="fixed-concept" name="concept" className="input" placeholder="Ej.: Alquiler del local" defaultValue={item?.concept} maxLength={120} required />
        </Field>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field id="fixed-category" label="Categoría" error={save.errors.category}>
            <CategorySelect id="fixed-category" categories={categories} defaultValue={item?.category} />
          </Field>
          <Field id="fixed-amount" label="Monto habitual" error={save.errors.amount}>
            <MoneyInput id="fixed-amount" name="amount" min="0.01" defaultValue={item?.amount} required />
          </Field>
        </div>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field id="fixed-frequency" label="Cada cuánto" error={save.errors.frequency}>
            <SelectMenu
              id="fixed-frequency"
              name="frequency"
              defaultValue={item?.frequency ?? "mensual"}
              keepOrder
              searchable={false}
              options={(Object.keys(frequencyLabel) as Frequency[]).map((f) => ({ value: f, label: frequencyLabel[f] }))}
            />
          </Field>
          <Field id="fixed-starts" label="Primer pago" error={save.errors.startsOn} hint="Si ya pasó, se suman los períodos que faltan.">
            <DatePicker id="fixed-starts" name="startsOn" defaultValue={item?.startsOn ?? today} />
          </Field>
        </div>
        {staff.length > 0 && (
          <Field id="fixed-employee" label="Sueldo de (opcional)" error={save.errors.employeeId} hint="Esa persona confirma cuando se lo pagaron.">
            <SelectMenu
              id="fixed-employee"
              name="employeeId"
              defaultValue={item?.employeeId ?? ""}
              noun="personas"
              searchPlaceholder="Buscar persona"
              searchable={staff.length > 7}
              options={[{ value: "", label: "Nadie: no es un sueldo" }, ...staff.map((e) => ({ value: e.id, label: e.name }))]}
            />
          </Field>
        )}
        <Field id="fixed-grace" label="Días para pagar (opcional)" error={save.errors.graceDays} hint="Ej.: 10 si la luz vence 10 días después. Vacío: sin vencimiento.">
          <input id="fixed-grace" name="graceDays" type="number" inputMode="numeric" min="0" max="365" step="1" className="input num" defaultValue={item?.graceDays ?? ""} />
        </Field>
        <PayerField id="fixed-payer" defaultValue={item?.payer} />
        <ErrorNotice message={save.message} />
        <Footer onClose={onClose} busy={save.busy} submitProps={save.submitProps} label={item ? "Guardar cambios" : "Agregar gasto fijo"} />
      </form>
    </AppDialog>
  );
}

/** Categoría de la lista (las de siempre y las aceptadas del negocio); una vieja que ya no está se conserva. */
function CategorySelect({ id, categories, defaultValue, ...aria }: { id: string; categories: string[]; defaultValue?: string; "aria-invalid"?: boolean; "aria-describedby"?: string }) {
  const options = defaultValue && !categories.some((c) => c.toLowerCase() === defaultValue.toLowerCase()) ? [...categories, defaultValue] : categories;
  return (
    <SelectMenu
      id={id}
      name="category"
      defaultValue={defaultValue ?? ""}
      placeholder="Elige una"
      searchPlaceholder="Buscar categoría"
      noun="categorías"
      options={options.map((c) => ({ value: c, label: c }))}
      {...aria}
    />
  );
}
