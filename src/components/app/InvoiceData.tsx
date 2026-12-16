import { actions } from "astro:actions";
import { useState } from "react";
import { Copy, ReceiptText, TriangleAlert } from "lucide-react";
import type { SaleInvoice, SaleLine } from "@/data/types";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { DialogFooter } from "@/components/ui/dialog";
import { formatBs } from "@/lib/format";
import { toast } from "@/scripts/dialogs";
import { refreshRegions } from "@/scripts/refresh";
import { AppDialog } from "./AppDialog";
import { Field, safeAction } from "./products/form";

/** Los datos del negocio y de la sucursal ante el SIN (Configuración › Facturación). */
export interface InvoicingSetup {
  taxId?: string;
  legalName?: string;
  branchCode?: number;
  posCode?: number;
  /** Dónde se completan: Configuración › Facturación. */
  settingsHref: string;
  /** Catálogo, para completar los datos de un producto. */
  catalogHref: string;
}

/** Un valor con su botón de copiar (para pegarlo en el Portal del SIN). Sin valor, dice que falta. */
function Value({ label, value }: { label: string; value?: string | number }) {
  const text = value === undefined || value === "" ? undefined : String(value);
  return (
    <div className="flex min-w-0 items-center justify-between gap-2">
      <div className="grid min-w-0">
        <span className="text-xs text-[var(--color-text-muted)]">{label}</span>
        <span className={text ? "truncate tabular-nums" : "inline-flex items-center gap-1 text-[var(--color-warning)]"}>
          {text ?? (
            <>
              <TriangleAlert size={14} strokeWidth={1.75} aria-hidden="true" />
              Falta
            </>
          )}
        </span>
      </div>
      {text && (
        <Button
          type="button"
          variant="ghost"
          size="icon"
          aria-label={`Copiar ${label.toLowerCase()}`}
          onClick={() => navigator.clipboard.writeText(text).then(() => toast(`${label}: copiado.`, "success"), () => toast("No se pudo copiar.", "error"))}
        >
          <Copy strokeWidth={1.75} aria-hidden="true" />
        </Button>
      )}
    </div>
  );
}

/**
 * «Datos para facturar»: lo que se copia en el Portal Web del SIN para hacer la factura de una venta, y «Marcar como
 * facturada» con su número. Caja Simple no emite la factura.
 */
export function InvoiceData({
  saleId,
  label,
  invoice,
  lines,
  total,
  setup,
  canMark,
  canUnmark,
}: {
  saleId: string;
  /** Qué venta es, para los textos y aria-label. */
  label: string;
  invoice: SaleInvoice;
  lines: SaleLine[];
  total: number;
  setup: InvoicingSetup;
  /** La dueña o quien registró la venta (la base decide igual). */
  canMark: boolean;
  /** Volver a «Por facturar»: solo la dueña. */
  canUnmark: boolean;
}) {
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const missing = lines.filter((l) => !l.sinActivityCode || !l.sinProductCode || !l.sinUnitCode).length;

  async function mark(number: string | null) {
    setBusy(true);
    setError("");
    const form = new FormData();
    form.append("saleId", saleId);
    if (number) form.append("number", number);
    const { error } = await safeAction(() => actions.markInvoiced(form));
    setBusy(false);
    if (error) return setError(error.message);
    setOpen(false);
    toast(number ? "Venta marcada como facturada." : "La venta volvió a «Por facturar».", "success");
    await refreshRegions(["history"]);
  }

  return (
    <AppDialog
      open={open}
      onOpenChange={setOpen}
      size="lg"
      title="Datos para facturar"
      description="Cópialos en el Portal Web del SIN para hacer la factura. Caja Simple no la emite."
      trigger={
        <Button type="button" variant="outline" size="sm" aria-label={`Datos para facturar: ${label}`}>
          <ReceiptText strokeWidth={1.75} aria-hidden="true" />
          Datos para facturar
        </Button>
      }
    >
      <div className="grid min-w-0 gap-5">
        <section className="grid gap-2" aria-labelledby={`issuer-${saleId}`}>
          <h3 id={`issuer-${saleId}`} className="text-sm font-semibold">
            Tu negocio
          </h3>
          <div className="grid gap-3 sm:grid-cols-2">
            <Value label="NIT" value={setup.taxId} />
            <Value label="Razón social" value={setup.legalName} />
            <Value label="Código de sucursal" value={setup.branchCode} />
            <Value label="Punto de venta" value={setup.posCode} />
          </div>
          {(!setup.taxId || setup.branchCode === undefined || setup.posCode === undefined) && (
            <p className="field-hint m-0">
              Complétalos en <a href={setup.settingsHref}>Configuración › Facturación</a>.
            </p>
          )}
        </section>

        <section className="grid gap-2" aria-labelledby={`customer-${saleId}`}>
          <h3 id={`customer-${saleId}`} className="text-sm font-semibold">
            Cliente
          </h3>
          <div className="grid gap-3 sm:grid-cols-2">
            <Value label="NIT o CI" value={invoice.taxId} />
            <Value label="Nombre o razón social" value={invoice.name} />
          </div>
        </section>

        <section className="grid min-w-0 gap-2" aria-labelledby={`lines-${saleId}`}>
          <h3 id={`lines-${saleId}`} className="text-sm font-semibold">
            Detalle
          </h3>
          {missing > 0 && (
            <p className="notice m-0">
              {missing === 1 ? "Un producto no tiene" : `${missing} productos no tienen`} sus datos para factura. Complétalos en el{" "}
              <a href={setup.catalogHref}>catálogo</a>.
            </p>
          )}
          <ul className="grid gap-3" role="list">
            {lines.map((l, i) => (
              <li key={i} className="grid gap-2 rounded-lg border p-3">
                <Value label="Descripción" value={l.name} />
                <div className="grid gap-3 sm:grid-cols-3">
                  <Value label="Actividad económica" value={l.sinActivityCode} />
                  <Value label="Código de producto SIN" value={l.sinProductCode} />
                  <Value label="Unidad de medida" value={l.sinUnitCode} />
                </div>
                <div className="grid gap-3 sm:grid-cols-4">
                  <Value label="Cantidad" value={l.qty} />
                  <Value label="Precio unitario" value={l.price.toFixed(2)} />
                  <Value label="Descuento" value={l.discount.toFixed(2)} />
                  <Value label="Subtotal" value={(l.qty * l.price - l.discount).toFixed(2)} />
                </div>
              </li>
            ))}
          </ul>
          <p className="m-0 flex justify-between font-semibold">
            <span>Total</span>
            <span className="tabular-nums">{formatBs(total)}</span>
          </p>
        </section>

        {invoice.status === "facturada" && (
          <p className="m-0">
            Facturada con el Nº <span className="font-semibold tabular-nums">{invoice.number}</span>.
          </p>
        )}

        {canMark && (
          <form
            className="grid gap-3"
            onSubmit={(e) => {
              e.preventDefault();
              const number = String(new FormData(e.currentTarget).get("number") ?? "").trim();
              if (!number) return setError("Escribe el número de la factura que te dio el Portal.");
              void mark(number);
            }}
            noValidate
          >
            <Field id={`invoice-number-${saleId}`} label={invoice.status === "facturada" ? "Corregir el número de factura" : "Número de factura"} hint="El que te dio el Portal del SIN al emitirla." error={error || undefined}>
              <Input id={`invoice-number-${saleId}`} name="number" inputMode="numeric" autoComplete="off" maxLength={30} defaultValue={invoice.number} />
            </Field>
            <DialogFooter>
              {canUnmark && invoice.status === "facturada" && (
                <Button type="button" variant="outline" disabled={busy} onClick={() => void mark(null)}>
                  Volver a «Por facturar»
                </Button>
              )}
              <Button type="submit" aria-busy={busy || undefined} aria-disabled={busy || undefined}>
                {busy ? "Guardando…" : "Marcar como facturada"}
              </Button>
            </DialogFooter>
          </form>
        )}
      </div>
    </AppDialog>
  );
}
