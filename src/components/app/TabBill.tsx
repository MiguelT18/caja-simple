// La precuenta, el cobro y las anulaciones de una cuenta (IDEAS.md, P6 a P8). Cobra quien tiene el turno de caja;
// quien atiende enseña la precuenta y el QR del negocio. La base decide quién puede hacer cada cosa.
import { actions } from "astro:actions";
import { navigate } from "astro:transitions/client";
import { BellRing, Check, ImagePlus, Minus, Plus, QrCode, TriangleAlert, Wallet } from "lucide-react";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import type { Tab, TabItem } from "@/data/tables";
import { formatBs, plural } from "@/lib/format";
import { flashToast, toast } from "@/scripts/dialogs";
import { shrinkImage } from "@/scripts/shrink-image";
import { AppDialog } from "./AppDialog";
import { safeAction } from "./products/form";

/** Lo que necesita una cuenta para cobrarse. */
export interface Money {
  /** Cajero o quien administra: aprueba anulaciones. */
  canVoid: boolean;
  /** El turno abierto en el que esta persona puede cobrar. */
  shiftId?: string;
  payQr?: string;
  /** El negocio factura (tiene NIT). */
  invoicing: boolean;
  /** Lo que descuentan hoy las promociones. */
  discount: number;
}

const cents = (n: number) => Math.round(n * 100) / 100;
const WARNING = { background: "var(--color-warning-soft)", color: "var(--color-warning)" };

export function BillDialog({ tab, money, onCharge, onClaim, onClose }: { tab: Tab; money: Money; onCharge?: () => void; onClaim: () => void; onClose: () => void }) {
  const [qr, setQr] = useState(false);
  const due = cents(tab.total - money.discount);
  const live = tab.items.filter((i) => i.state !== "anulado");
  const waiting = live.filter((i) => i.state !== "entregado").reduce((s, i) => s + i.qty, 0);
  // Como en la mesa: «3 Pacú», aunque se hayan pedido en dos comandas.
  const lines = [...live.reduce((m, i) => m.set(`${i.name}|${i.price}`, { name: i.name, price: i.price, qty: (m.get(`${i.name}|${i.price}`)?.qty ?? 0) + i.qty }), new Map<string, Pick<TabItem, "name" | "price" | "qty">>())];

  return (
    <AppDialog title={`Precuenta · ${tab.label}`} description="Muéstrala al cliente. No es una factura." size="sm" onClose={onClose}>
      {waiting > 0 && (
        <p className="notice flex items-center gap-2" style={WARNING}>
          <TriangleAlert size={18} strokeWidth={1.75} aria-hidden="true" />
          Hay {plural(waiting, "plato sin entregar", "platos sin entregar")}.
        </p>
      )}
      <ul className="m-0 grid list-none gap-1 p-0">
        {lines.map(([key, l]) => (
          <li key={key} className="flex gap-3">
            <span className="num w-8 shrink-0 font-bold">{l.qty}×</span>
            <span className="min-w-0 flex-1">{l.name}</span>
            <span className="num">{formatBs(l.qty * l.price)}</span>
          </li>
        ))}
        {money.discount > 0 && (
          <li className="flex justify-between gap-3">
            <span>Promociones de hoy</span>
            <span className="num">−{formatBs(money.discount)}</span>
          </li>
        )}
      </ul>
      <p className="m-0 flex items-baseline justify-between gap-3 text-2xl font-extrabold">
        <span>Total</span>
        <span className="num">{formatBs(due)}</span>
      </p>
      {qr && money.payQr && (
        <figure className="m-0 grid justify-items-center gap-2">
          <img src={money.payQr} alt="QR de cobro del negocio" className="w-full max-w-72 rounded-lg" style={{ background: "var(--color-qr-paper)" }} />
          <figcaption className="num font-bold">Pagar {formatBs(due)}</figcaption>
        </figure>
      )}
      <div className="grid gap-2 [&>button]:min-h-11">
        {onCharge && (
          <Button type="button" onClick={onCharge}>
            <Wallet />
            Cobrar
          </Button>
        )}
        {money.payQr && (
          <Button type="button" variant="outline" aria-expanded={qr} onClick={() => setQr(!qr)}>
            <QrCode />
            {qr ? "Ocultar el QR" : "Mostrar QR de cobro"}
          </Button>
        )}
        {!onCharge &&
          (tab.claimsPaid ? (
            <p className="m-0 flex items-center justify-center gap-2">
              <Check size={18} strokeWidth={1.75} aria-hidden="true" />
              Caja avisada: confirma el pago antes de cobrar.
            </p>
          ) : (
            <Button type="button" variant="outline" onClick={onClaim}>
              <BellRing />
              Avisar a caja: pagó por QR
            </Button>
          ))}
      </div>
    </AppDialog>
  );
}

const METHODS = [
  ["efectivo", "Efectivo"],
  ["qr", "QR"],
  ["transferencia", "Transferencia"],
] as const;

export function ChargeDialog({ tab, money, mapHref, onClose }: { tab: Tab; money: Money; mapHref: string; onClose: () => void }) {
  // Lo pone quien cobra: reintentar (sin respuesta del servidor) no cobra dos veces.
  const [saleId] = useState(() => crypto.randomUUID());
  const [method, setMethod] = useState<(typeof METHODS)[number][0]>(tab.claimsPaid ? "qr" : "efectivo");
  const [paid, setPaid] = useState("");
  const [cash, setCash] = useState("");
  const [receipt, setReceipt] = useState<File>();
  const [invoice, setInvoice] = useState<{ taxId: string; name: string }>();
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const due = cents(tab.total - money.discount);
  const cashPart = method === "efectivo" ? 0 : cents(Number(cash) || 0);
  // Lo que tiene que entrar en billetes: el total, o la parte en efectivo de un pago combinado.
  const inCash = method === "efectivo" ? due : cashPart;
  const change = paid ? cents(Number(paid) - inCash) : undefined;

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    if (cashPart >= due && method !== "efectivo") return setError("La parte en efectivo tiene que ser menor que el total.");
    if (method !== "efectivo" && !receipt) return setError("Sube el comprobante del pago.");
    setError("");
    setBusy(true);
    const result = await safeAction(() =>
      actions.chargeTab({ orderId: tab.id, saleId, shiftId: money.shiftId!, payment: method, cashPart: cashPart || undefined, invoice }),
    );
    if (result.error) {
      setBusy(false);
      return setError(result.error.message);
    }
    let message = `${tab.label}: cobrada ${formatBs(due)}.`;
    if (receipt && method !== "efectivo") {
      const form = new FormData();
      form.append("saleId", saleId);
      form.append("image", receipt);
      const upload = await safeAction(() => actions.attachSaleReceipt(form));
      if (upload.error) {
        message = "Cobrada, pero no se subió el comprobante.";
        toast(`${upload.error.message} Adjúntalo desde Ventas.`, "error");
      }
    }
    localStorage.removeItem(`comanda:${tab.id}`);
    flashToast(message);
    await navigate(mapHref);
  }

  return (
    <AppDialog title={`Cobrar · ${tab.label}`} size="sm" onClose={onClose}>
      <form className="grid gap-4" onSubmit={submit}>
        <p className="m-0 flex items-baseline justify-between gap-3 text-2xl font-extrabold">
          <span>Total</span>
          <span className="num">{formatBs(due)}</span>
        </p>
        {tab.claimsPaid && (
          <p className="notice flex items-center gap-2" style={WARNING}>
            <TriangleAlert size={18} strokeWidth={1.75} aria-hidden="true" />
            Avisaron que pagó por QR: confírmalo en tu banco antes de cobrar.
          </p>
        )}
        <fieldset className="m-0 flex flex-wrap gap-x-5 gap-y-1 border-0 p-0">
          <legend className="field-label">Cómo paga</legend>
          {METHODS.map(([value, label]) => (
            <label key={value} className="flex min-h-11 items-center gap-2">
              <input type="radio" name="method" value={value} checked={method === value} onChange={() => setMethod(value)} />
              {label}
            </label>
          ))}
        </fieldset>
        {method !== "efectivo" && (
          <>
            <label className="grid gap-1">
              <span className="field-label">Parte en efectivo (Bs, si paga de las dos formas)</span>
              <input className="input num" type="number" inputMode="decimal" min="0" step="0.01" autoComplete="off" value={cash} onChange={(e) => setCash(e.target.value)} />
            </label>
            {cashPart > 0 && cashPart < due && (
              <p className="num m-0">
                {formatBs(cashPart)} en efectivo y {formatBs(due - cashPart)} por {method === "qr" ? "QR" : "transferencia"}.
              </p>
            )}
            <label className="border-input flex min-h-11 cursor-pointer items-center justify-center gap-2 rounded-lg border border-dashed p-3 font-bold focus-within:outline-2 focus-within:outline-[var(--color-primary)]">
              <ImagePlus size={20} strokeWidth={1.75} aria-hidden="true" />
              <span className="min-w-0 truncate">{receipt ? "Comprobante listo: cambiar" : "Subir comprobante"}</span>
              <input
                type="file"
                className="sr-only"
                accept="image/jpeg,image/png,image/webp,image/heic"
                onChange={async (e) => {
                  const file = e.target.files?.[0];
                  setReceipt(file && (await shrinkImage(file)));
                }}
              />
            </label>
          </>
        )}
        {inCash > 0 && inCash <= due && (
          <label className="grid gap-1">
            <span className="field-label">Paga con (Bs)</span>
            <input className="input num" type="number" inputMode="decimal" min="0" step="0.01" autoComplete="off" value={paid} onChange={(e) => setPaid(e.target.value)} />
          </label>
        )}
        <p className="num m-0 text-xl font-bold empty:hidden" aria-live="polite">
          {change === undefined ? "" : change < 0 ? `Faltan ${formatBs(-change)}` : `Cambio: ${formatBs(change)}`}
        </p>
        {money.invoicing && (
          <div className="grid gap-2">
            <label className="flex min-h-11 items-center gap-2">
              <input type="checkbox" checked={!!invoice} onChange={(e) => setInvoice(e.target.checked ? { taxId: "", name: "" } : undefined)} />
              Pide factura
            </label>
            {invoice && (
              <>
                <label className="grid gap-1">
                  <span className="field-label">NIT o CI</span>
                  <input className="input num" inputMode="numeric" maxLength={20} autoComplete="off" required value={invoice.taxId} onChange={(e) => setInvoice({ ...invoice, taxId: e.target.value })} />
                </label>
                <label className="grid gap-1">
                  <span className="field-label">Nombre o razón social</span>
                  <input className="input" maxLength={120} autoComplete="off" required value={invoice.name} onChange={(e) => setInvoice({ ...invoice, name: e.target.value })} />
                </label>
              </>
            )}
          </div>
        )}
        <p className="field-error m-0" role="alert">
          {error}
        </p>
        <Button type="submit" className="min-h-11" disabled={busy}>
          <Wallet />
          Cobrar {formatBs(due)}
        </Button>
      </form>
    </AppDialog>
  );
}

const REASONS = ["El cliente cambió de idea", "Error del mesero", "Se demoró mucho"];

/** Pide el motivo (y, al anular un plato, cuántos). */
export function VoidDialog({
  title,
  description,
  confirmLabel,
  maxQty = 1,
  onConfirm,
  onClose,
}: {
  title: string;
  description: string;
  confirmLabel: string;
  maxQty?: number;
  onConfirm: (reason: string, qty: number) => void;
  onClose: () => void;
}) {
  const [reason, setReason] = useState("");
  const [other, setOther] = useState("");
  const [qty, setQty] = useState(maxQty);
  const [error, setError] = useState("");
  return (
    <AppDialog title={title} description={description} size="sm" onClose={onClose}>
      <form
        className="grid gap-4"
        onSubmit={(e) => {
          e.preventDefault();
          const value = (reason === "otro" ? other : reason).trim();
          if (!value) return setError("Elige el motivo.");
          onConfirm(value, qty);
        }}
      >
        <fieldset className="m-0 grid gap-1 border-0 p-0">
          <legend className="field-label">Motivo</legend>
          {[...REASONS, "otro"].map((r) => (
            <label key={r} className="flex min-h-11 items-center gap-2">
              <input type="radio" name="reason" value={r} checked={reason === r} onChange={() => setReason(r)} />
              {r === "otro" ? "Otro" : r}
            </label>
          ))}
          {reason === "otro" && (
            <label className="block">
              <span className="sr-only">Escribe el motivo</span>
              <input className="input w-full" maxLength={120} autoFocus value={other} onChange={(e) => setOther(e.target.value)} />
            </label>
          )}
        </fieldset>
        {maxQty > 1 && (
          <div className="flex items-center gap-3" role="group" aria-label="Cuántos anular">
            <span className="flex-1">Cuántos</span>
            <Button type="button" variant="outline" size="icon" className="pointer-coarse:size-11" aria-label="Uno menos" disabled={qty <= 1} onClick={() => setQty(qty - 1)}>
              <Minus />
            </Button>
            <span className="num w-10 text-center font-bold" aria-live="polite">
              {qty} de {maxQty}
            </span>
            <Button type="button" variant="outline" size="icon" className="pointer-coarse:size-11" aria-label="Uno más" disabled={qty >= maxQty} onClick={() => setQty(qty + 1)}>
              <Plus />
            </Button>
          </div>
        )}
        <p className="field-error m-0" role="alert">
          {error}
        </p>
        <Button type="submit" variant="destructive" className="min-h-11">
          {confirmLabel}
        </Button>
      </form>
    </AppDialog>
  );
}
