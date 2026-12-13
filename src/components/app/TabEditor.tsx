// La cuenta de una mesa: lo ya pedido y la comanda que se está anotando. Lo anotado y sin enviar se guarda en este
// equipo (localStorage), así no se pierde al salir ni sin conexión; reintentar el envío no duplica la comanda.
import { actions } from "astro:actions";
import { navigate } from "astro:transitions/client";
import { ArrowRightLeft, Ban, BellRing, Check, ChefHat, CircleDashed, Combine, Minus, Plus, Receipt, Search, Wallet, Send, SquarePlus, StickyNote, X } from "lucide-react";
import { useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { formatBs, plural } from "@/lib/format";
import type { ItemState, MenuDish, Tab, TabItem } from "@/data/tables";
import { refreshRegions } from "@/scripts/refresh";
import { confirmDialog, flashToast, toast } from "@/scripts/dialogs";
import { AppDialog } from "./AppDialog";
import { BillDialog, ChargeDialog, VoidDialog, type Money } from "./TabBill";
import { safeAction } from "./products/form";

interface Line {
  key: string;
  productId: string;
  qty: number;
  note?: string;
  /** Solo en los platos sin precio fijo. */
  price?: string;
}

interface Draft {
  ticketId: string;
  lines: Line[];
}

interface Props {
  tab: Tab;
  dishes: MenuDish[];
  /** Ids de los más pedidos. */
  favorites: string[];
  freeTables: { id: string; name: string }[];
  otherTabs: { id: string; label: string }[];
  /** La página del mapa de mesas. */
  mapHref: string;
  money: Money;
}

const STATES: Record<ItemState, { label: string; chip: string; Icon: typeof Check }> = {
  pendiente: { label: "En cola", chip: "chip-neutral", Icon: CircleDashed },
  preparando: { label: "Preparando", chip: "chip-info", Icon: ChefHat },
  listo: { label: "Listo", chip: "chip-income", Icon: BellRing },
  entregado: { label: "Entregado", chip: "chip-neutral", Icon: Check },
  anulado: { label: "Anulado", chip: "chip-warning", Icon: Ban },
};

const newDraft = (): Draft => ({ ticketId: crypto.randomUUID(), lines: [] });

/** La comanda sin enviar de una cuenta, guardada en el equipo. */
function useDraft(orderId: string) {
  const key = `comanda:${orderId}`;
  const [draft, setDraft] = useState<Draft>();
  useEffect(() => {
    let saved: Draft | undefined;
    try {
      saved = JSON.parse(localStorage.getItem(key) ?? "null") ?? undefined;
    } catch {
      // Borrador dañado: se empieza de nuevo.
    }
    setDraft(saved ?? newDraft());
  }, [key]);
  useEffect(() => {
    if (!draft) return;
    if (draft.lines.length) localStorage.setItem(key, JSON.stringify(draft));
    else localStorage.removeItem(key);
  }, [draft, key]);
  const update = (change: (lines: Line[]) => Line[]) => setDraft((d) => d && { ...d, lines: change(d.lines) });
  return { draft, update, reset: () => setDraft(newDraft()) };
}

type Picker = "mover" | "sumar" | "juntar";

export default function TabEditor({ tab, dishes, favorites, freeTables, otherTabs, mapHref, money }: Props) {
  const { draft, update, reset } = useDraft(tab.id);
  const [query, setQuery] = useState("");
  const [category, setCategory] = useState(favorites.length ? "favoritos" : "todo");
  const [review, setReview] = useState(false);
  const [busy, setBusy] = useState(false);
  const [picker, setPicker] = useState<Picker>();
  const [dialog, setDialog] = useState<"precuenta" | "cobrar" | "anular">();
  /** El plato que se está anulando. */
  const [voiding, setVoiding] = useState<TabItem>();

  const lines = draft?.lines ?? [];
  const dishOf = (id: string) => dishes.find((d) => d.id === id);
  const priceOf = (l: Line) => dishOf(l.productId)?.price ?? Number(l.price || 0);
  const count = lines.reduce((s, l) => s + l.qty, 0);
  const draftTotal = lines.reduce((s, l) => s + l.qty * priceOf(l), 0);
  const inDraft = (id: string) => lines.filter((l) => l.productId === id).reduce((s, l) => s + l.qty, 0);

  const categories = [...new Set(dishes.map((d) => d.category))].sort((a, b) => a.localeCompare(b, "es"));
  const search = query.trim().toLocaleLowerCase("es");
  const shown = search
    ? dishes.filter((d) => d.name.toLocaleLowerCase("es").includes(search))
    : category === "favoritos"
      ? favorites.map((id) => dishOf(id)!)
      : dishes.filter((d) => category === "todo" || d.category === category);

  function add(dish: MenuDish) {
    update((all) => {
      // Suma a la línea sin nota; una con nota es otro plato («sin cebolla»).
      const same = all.find((l) => l.productId === dish.id && !l.note);
      return same ? all.map((l) => (l === same ? { ...l, qty: Math.min(l.qty + 1, 99) } : l)) : [...all, { key: crypto.randomUUID(), productId: dish.id, qty: 1 }];
    });
    if (dish.price === null) setReview(true);
  }
  const change = (key: string, patch: Partial<Line>) => update((all) => all.map((l) => (l.key === key ? { ...l, ...patch } : l)).filter((l) => l.qty > 0));

  /** Corre una acción de la cuenta: avisa el error o actualiza la página. */
  async function run(call: () => Promise<{ data?: unknown; error?: { message: string } }>, done?: string) {
    setBusy(true);
    const { error } = await safeAction(call);
    if (error) toast(error.message, "error");
    else {
      if (done) toast(done, "success");
      await refreshRegions(["tab", "page-description"]);
    }
    setBusy(false);
    return !error;
  }

  async function send() {
    if (!draft || !lines.length) return;
    if (lines.some((l) => priceOf(l) <= 0)) {
      setReview(true);
      return toast("Escribe el precio de los platos que no lo tienen.", "error");
    }
    const items = lines.map((l) => ({ productId: l.productId, qty: l.qty, note: l.note?.trim() || undefined, price: dishOf(l.productId)?.price === null ? priceOf(l) : undefined }));
    if (await run(() => actions.sendTicket({ ticketId: draft.ticketId, orderId: tab.id, items }), "Comanda enviada.")) {
      reset();
      setReview(false);
    }
  }

  async function askBill() {
    if (count && !(await confirmDialog(`Hay ${plural(count, "plato anotado", "platos anotados")} sin enviar: no entran en la cuenta.`, { title: "¿Pedir la cuenta igual?", confirmLabel: "Pedir la cuenta" }))) return;
    if (await run(() => actions.requestBill({ orderId: tab.id }))) setDialog("precuenta");
  }

  async function voidItem(item: TabItem, reason: string, qty: number) {
    setVoiding(undefined);
    if (money.canVoid) await run(() => actions.voidItem({ itemId: item.id, qty, reason }), "Plato anulado.");
    else await run(() => actions.requestVoid({ itemId: item.id, reason }), "Anulación pedida: la aprueba la caja.");
  }

  async function voidTab(reason?: string) {
    setDialog(undefined);
    setBusy(true);
    const { error } = await safeAction(() => actions.voidTab({ orderId: tab.id, reason }));
    setBusy(false);
    if (error) return toast(error.message, "error");
    localStorage.removeItem(`comanda:${tab.id}`);
    flashToast(reason ? "Cuenta anulada." : "Cuenta cerrada sin consumo.");
    await navigate(mapHref);
  }

  async function pick(target: { id: string; name: string }) {
    const kind = picker!;
    setPicker(undefined);
    if (kind === "juntar") {
      if (!(await confirmDialog(`Todo lo pedido aquí pasa a ${target.name} y esta cuenta se cierra.`, { title: `¿Juntar con ${target.name}?`, confirmLabel: "Juntar" }))) return;
      setBusy(true);
      const { error } = await safeAction(() => actions.mergeTabs({ orderId: tab.id, intoId: target.id }));
      setBusy(false);
      if (error) return toast(error.message, "error");
      // Lo anotado sin enviar se va con la cuenta nueva.
      const pending = localStorage.getItem(`comanda:${tab.id}`);
      if (pending) localStorage.setItem(`comanda:${target.id}`, pending);
      localStorage.removeItem(`comanda:${tab.id}`);
      flashToast("Cuentas juntadas.");
      return navigate(`${mapHref}/${target.id}`);
    }
    const action = kind === "mover" ? actions.moveTab : actions.addTabTable;
    await run(() => action({ orderId: tab.id, tableId: target.id }), kind === "mover" ? `Ahora es la ${target.name}.` : `${target.name} sumada a la cuenta.`);
  }

  const pickers: Record<Picker, { title: string; options: { id: string; name: string }[]; empty: string }> = {
    mover: { title: "Cambiar de mesa", options: freeTables, empty: "No hay mesas libres." },
    sumar: { title: "Sumar otra mesa", options: freeTables, empty: "No hay mesas libres." },
    juntar: { title: "Juntar con otra cuenta", options: otherTabs.map((t) => ({ id: t.id, name: t.label })), empty: "No hay otras cuentas abiertas." },
  };

  const empty = tab.items.every((i) => i.state === "anulado");
  const canCharge = !!money.shiftId && !empty;

  return (
    <div className="grid gap-6">
      <div className="flex flex-wrap gap-2 pointer-coarse:[&>button]:min-h-11">
        {canCharge && (
          <Button type="button" onClick={() => setDialog("cobrar")} disabled={busy}>
            <Wallet />
            Cobrar <span className="num">{formatBs(tab.total - money.discount)}</span>
          </Button>
        )}
        <Button type="button" variant="outline" onClick={askBill} disabled={busy || empty}>
          <Receipt />
          {tab.status === "por_cobrar" ? "Ver la precuenta" : "Pedir la cuenta"}
        </Button>
        {tab.tableId && (
          <>
            <Button type="button" variant="outline" onClick={() => setPicker("mover")} disabled={busy}>
              <ArrowRightLeft />
              Cambiar mesa
            </Button>
            <Button type="button" variant="outline" onClick={() => setPicker("sumar")} disabled={busy}>
              <SquarePlus />
              Sumar mesa
            </Button>
          </>
        )}
        <Button type="button" variant="outline" onClick={() => setPicker("juntar")} disabled={busy}>
          <Combine />
          Juntar
        </Button>
        {(empty || money.canVoid) && (
          <Button
            type="button"
            variant="outline"
            disabled={busy}
            onClick={async () => {
              if (!empty) return setDialog("anular");
              if (await confirmDialog("No tiene nada pedido: la mesa queda libre.", { title: "¿Cerrar la cuenta?", confirmLabel: "Cerrar cuenta" })) await voidTab();
            }}
          >
            <Ban />
            {empty ? "Cerrar sin consumo" : "Anular cuenta"}
          </Button>
        )}
      </div>

      {tab.items.length > 0 && (
        <section className="grid gap-2" aria-labelledby="sent-title">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 id="sent-title" className="text-xl font-extrabold">
              Pedido · <span className="num">{formatBs(tab.total)}</span>
            </h2>
            {tab.ready > 0 && (
              <Button type="button" onClick={() => run(() => actions.deliverItems({ orderId: tab.id }), "Entregado.")} disabled={busy}>
                <Check />
                Entregar lo listo ({tab.ready})
              </Button>
            )}
          </div>
          <ul className="card grid gap-1 p-2">
            {tab.items.map((i) => {
              const state = STATES[i.state];
              return (
                <li key={i.id} className="grid grid-cols-[2rem_minmax(0,1fr)] gap-x-3 gap-y-1 px-2 py-2">
                  <span className="num font-bold">{i.qty}×</span>
                  <span className="flex min-w-0 items-start justify-between gap-3">
                    <span className="min-w-0">
                      <span className={i.state === "anulado" ? "line-through" : ""}>{i.name}</span>
                      {i.note && <span className="text-muted-foreground block text-sm">{i.note}</span>}
                      {i.voidReason && (
                        <span className="text-muted-foreground block text-sm">
                          {i.voidRequested ? "Piden anular" : "Anulado"}: {i.voidReason}
                        </span>
                      )}
                    </span>
                    <span className="num shrink-0 text-sm">{formatBs(i.qty * i.price)}</span>
                  </span>
                  <span className="col-start-2 flex flex-wrap items-center gap-2">
                    <span className={`chip ${state.chip} inline-flex items-center gap-1`}>
                      <state.Icon size={14} strokeWidth={1.75} aria-hidden="true" />
                      {state.label}
                    </span>
                    <span className="ml-auto flex flex-wrap justify-end gap-2 pointer-coarse:[&>button]:min-h-11">
                      {i.state === "listo" && (
                        <Button type="button" size="sm" onClick={() => run(() => actions.deliverItems({ orderId: tab.id, itemId: i.id }))} disabled={busy}>
                          Entregar
                        </Button>
                      )}
                      {i.state !== "anulado" && !i.voidRequested && (
                        <Button type="button" size="sm" variant="ghost" aria-label={`${money.canVoid ? "Anular" : "Pedir anulación de"} ${i.name}`} onClick={() => setVoiding(i)} disabled={busy}>
                          <Ban />
                          {money.canVoid ? "Anular" : "Pedir anulación"}
                        </Button>
                      )}
                      {i.voidRequested && money.canVoid && (
                        <>
                          <Button type="button" size="sm" variant="outline" onClick={() => run(() => actions.rejectVoid({ itemId: i.id }), "Anulación rechazada.")} disabled={busy}>
                            Rechazar
                          </Button>
                          <Button type="button" size="sm" variant="destructive" onClick={() => run(() => actions.voidItem({ itemId: i.id }), "Plato anulado.")} disabled={busy}>
                            Aprobar anulación
                          </Button>
                        </>
                      )}
                    </span>
                  </span>
                </li>
              );
            })}
          </ul>
        </section>
      )}

      <section className="grid min-w-0 gap-3" aria-labelledby="menu-title">
        <h2 id="menu-title" className="text-xl font-extrabold">
          Agregar
        </h2>
        <label className="relative block">
          <span className="sr-only">Buscar en el menú</span>
          <Search size={18} strokeWidth={1.75} aria-hidden="true" className="text-muted-foreground absolute top-1/2 left-3 -translate-y-1/2" />
          <input type="search" className="input w-full" style={{ paddingLeft: "2.5rem" }} placeholder="Buscar en el menú" value={query} onChange={(e) => setQuery(e.target.value)} autoComplete="off" />
        </label>
        {!search && (
          <div className="flex gap-2 overflow-x-auto pb-1" role="group" aria-label="Categorías">
            {[...(favorites.length ? [["favoritos", "Favoritos"]] : []), ["todo", "Todo"], ...categories.map((c) => [c, c])].map(([value, label]) => (
              <Button key={value} type="button" size="sm" className="shrink-0 pointer-coarse:min-h-11" variant={category === value ? "default" : "outline"} aria-pressed={category === value} onClick={() => setCategory(value)}>
                {label}
              </Button>
            ))}
          </div>
        )}
        {dishes.length === 0 ? (
          <p className="empty-state">Esta sucursal todavía no tiene platos en el menú.</p>
        ) : shown.length === 0 ? (
          <p className="empty-state">Nada con «{query.trim()}».</p>
        ) : (
          <ul className="grid gap-2" style={{ gridTemplateColumns: "repeat(auto-fill, minmax(9.5rem, 1fr))" }}>
            {shown.map((d) => {
              const n = inDraft(d.id);
              const out = d.left === 0;
              return (
                <li key={d.id} className="grid">
                  <button
                    type="button"
                    onClick={() => add(d)}
                    disabled={out || !draft}
                    className="bg-card hover:bg-[var(--color-surface-hover)] grid min-h-24 cursor-pointer content-between gap-2 rounded-lg p-3 text-left disabled:cursor-default disabled:opacity-60"
                    style={n ? { boxShadow: "inset 0 0 0 2px var(--color-primary)" } : undefined}
                  >
                    <span className="font-bold leading-snug">{d.name}</span>
                    <span className="flex items-end justify-between gap-2">
                      <span className="grid">
                        <span className="num">{d.price === null ? "Precio al pedir" : formatBs(d.price)}</span>
                        {d.left !== null && <span className="text-muted-foreground text-xs">{out ? "Agotado" : `Quedan ${d.left}`}</span>}
                      </span>
                      {n > 0 && (
                        <span className="chip chip-neutral num">
                          {n}
                          <span className="sr-only"> anotados</span>
                        </span>
                      )}
                    </span>
                  </button>
                </li>
              );
            })}
          </ul>
        )}
      </section>

      {count > 0 && (
        <div className="bg-background sticky bottom-0 z-10 -mx-2 grid gap-2 rounded-t-xl border border-[var(--color-border-strong)] p-3 shadow-[var(--shadow-md)]" style={{ background: "var(--color-surface)" }}>
          {review && (
            <ul className="grid max-h-[50dvh] gap-3 overflow-y-auto" aria-label="Sin enviar">
              {lines.map((l) => {
                const dish = dishOf(l.productId);
                const name = dish?.name ?? "Plato quitado del menú";
                return (
                  <li key={l.key} className="grid gap-2">
                    <div className="flex items-center gap-2">
                      <span className="min-w-0 flex-1 font-semibold">{name}</span>
                      <Button type="button" variant="outline" size="icon" className="pointer-coarse:size-11" aria-label={`Uno menos de ${name}`} onClick={() => change(l.key, { qty: l.qty - 1 })}>
                        {l.qty === 1 ? <X /> : <Minus />}
                      </Button>
                      <span className="num w-6 text-center font-bold" aria-live="polite">
                        {l.qty}
                      </span>
                      <Button type="button" variant="outline" size="icon" className="pointer-coarse:size-11" aria-label={`Uno más de ${name}`} onClick={() => change(l.key, { qty: Math.min(l.qty + 1, 99) })}>
                        <Plus />
                      </Button>
                    </div>
                    <div className="flex gap-2">
                      <label className="relative block min-w-0 flex-1">
                        <span className="sr-only">Nota para {name}</span>
                        <StickyNote size={16} strokeWidth={1.75} aria-hidden="true" className="text-muted-foreground absolute top-1/2 left-3 -translate-y-1/2" />
                        <input className="input w-full" style={{ paddingLeft: "2.25rem" }} placeholder="Nota: sin cebolla…" maxLength={120} value={l.note ?? ""} onChange={(e) => change(l.key, { note: e.target.value })} />
                      </label>
                      {dish?.price === null && (
                        <label className="block w-28">
                          <span className="sr-only">Precio de {name} en bolivianos</span>
                          <input className="input num w-full" type="number" inputMode="decimal" min="0" step="0.01" placeholder="Bs" value={l.price ?? ""} onChange={(e) => change(l.key, { price: e.target.value })} />
                        </label>
                      )}
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
          <div className="flex gap-2">
            <Button type="button" variant="outline" className="pointer-coarse:min-h-11" aria-expanded={review} onClick={() => setReview(!review)}>
              {review ? "Ocultar" : "Revisar"}
              <span className="sr-only"> lo anotado sin enviar</span>
            </Button>
            <Button type="button" className="min-w-0 flex-1 pointer-coarse:min-h-11" onClick={send} disabled={busy}>
              <Send />
              <span className="truncate">
                Enviar {count} · <span className="num">{formatBs(draftTotal)}</span>
              </span>
            </Button>
          </div>
        </div>
      )}

      {dialog === "precuenta" && (
        <BillDialog
          tab={tab}
          money={money}
          onCharge={canCharge ? () => setDialog("cobrar") : undefined}
          onClaim={() => run(() => actions.claimPaid({ orderId: tab.id }), "Caja avisada.")}
          onClose={() => setDialog(undefined)}
        />
      )}
      {dialog === "cobrar" && <ChargeDialog tab={tab} money={money} mapHref={mapHref} onClose={() => setDialog(undefined)} />}
      {dialog === "anular" && (
        <VoidDialog title={`Anular ${tab.label}`} description="No se cobra. Lo ya preparado queda como merma." confirmLabel="Anular cuenta" onConfirm={(reason) => voidTab(reason)} onClose={() => setDialog(undefined)} />
      )}
      {voiding && (
        <VoidDialog
          title={`${money.canVoid ? "Anular" : "Pedir anulación"}: ${voiding.name}`}
          description={money.canVoid ? "La cocina lo ve tachado." : "La aprueba la caja o quien administra."}
          confirmLabel={money.canVoid ? "Anular" : "Pedir anulación"}
          maxQty={money.canVoid ? voiding.qty : 1}
          onConfirm={(reason, qty) => voidItem(voiding, reason, qty)}
          onClose={() => setVoiding(undefined)}
        />
      )}

      {picker && (
        <AppDialog title={pickers[picker].title} size="sm" onClose={() => setPicker(undefined)}>
          {pickers[picker].options.length === 0 ? (
            <p className="m-0">{pickers[picker].empty}</p>
          ) : (
            <ul className="grid gap-2" style={{ gridTemplateColumns: "repeat(auto-fill, minmax(7rem, 1fr))" }}>
              {pickers[picker].options.map((o) => (
                <li key={o.id} className="grid">
                  <Button type="button" variant="outline" className="h-auto min-h-12 whitespace-normal" onClick={() => pick(o)}>
                    {o.name}
                  </Button>
                </li>
              ))}
            </ul>
          )}
        </AppDialog>
      )}
    </div>
  );
}
