import { actions } from "astro:actions";
import { useEffect, useRef, useState } from "react";
import { CircleCheck, CircleDot, Copy, ImagePlus, Layers, Lock, Package, Shirt, Trash2, UtensilsCrossed } from "lucide-react";
import type { BusinessKind, Category, ProductFormConfig, ProductSection, SaleMode } from "@/data/types";
import type { CatalogEntry } from "@/data/queries";
import type { PlanLimits } from "@/data/plans";
import { formatBs } from "@/lib/format";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { colorOf, saleMode } from "./catalog";
import { Field, FilePicker, MoneyInput, safeAction, useActionForm } from "./form";
import { ProductCard } from "./ProductCard";
import { ComboFields } from "./ComboFields";
import { PaidPreview } from "./PaidPreview";
import { SelectMenu } from "../SelectMenu";
import { ScanBarcode } from "./ScanBarcode";
import { MODES, ProductFormSettings } from "./ProductFormSettings";
import { navigate } from "astro:transitions/client";
import { confirmDialog, toast } from "@/scripts/dialogs";
import { clearDraft, confirmDiscard, draftKey, hasDraft, keepDraft } from "@/scripts/drafts";
import { shrinkInput } from "@/scripts/shrink-image";

type Branch = { id: string; name: string };
const MODE_ICONS = { stock: Package, open: UtensilsCrossed, free: Shirt, combo: Layers } as const;
const IMAGE_TYPES = ["image/jpeg", "image/png", "image/webp"];

/** Lo que muestra la vista previa: se lee del formulario en cada cambio (los campos no son controlados). */
type Snapshot = { name: string; categoryId: string; branches: { id: string; on: boolean; price: string; stock: string }[] };

function read(form: HTMLFormElement, branches: Branch[]): Snapshot {
  const value = (id: string) => (form.querySelector<HTMLInputElement>(`#${CSS.escape(id)}`)?.value ?? "").trim();
  return {
    name: value("product-name"),
    categoryId: value("product-category-value"),
    branches: branches.map((b) => ({
      id: b.id,
      on: form.querySelector<HTMLInputElement>(`#sell-${CSS.escape(b.id)}`)?.checked ?? true,
      price: value(`price-${b.id}`),
      stock: value(`stock-${b.id}`),
    })),
  };
}

/** Cómo está una sección ahora: el valor de cada campo con nombre (incluidos los ocultos). Para ver si cambió. */
function fingerprint(section: Element) {
  return [...section.querySelectorAll<HTMLInputElement>("input[name], select[name], textarea[name]")]
    .map((c) => `${c.name}=${c.type === "checkbox" || c.type === "radio" ? c.checked : c.type === "file" ? (c.files?.length ?? 0) : c.value}`)
    .join("&");
}

/**
 * Una sección de la página: título, ayuda corta y su cuerpo en una superficie elevada. Con cambios sin guardar
 * (`dirty`) lleva la etiqueta «Sin guardar» y un contorno: no se avisa solo con color.
 */
function Section({ id, title, hint, children, aside, bare, dirty }: { id: string; title: string; hint?: string; children: React.ReactNode; aside?: React.ReactNode; bare?: boolean; dirty?: Set<string> }) {
  const changed = dirty?.has(id);
  return (
    <section id={`section-${id}`} data-section={id} aria-labelledby={`${id}-title`} className={cn("grid min-w-0 scroll-mt-6", bare ? "gap-5" : "gap-3")}>
      {/* Sin tarjeta, el contorno de «Sin guardar» va por fuera del control: gap-5 le deja aire bajo el encabezado. */}
      <div className="flex min-w-0 flex-wrap items-end justify-between gap-x-4 gap-y-3">
        <div className="grid min-w-0 gap-0.5">
          <h2 id={`${id}-title`} className="m-0 flex flex-wrap items-center gap-2 text-xl font-extrabold tracking-[-0.02em]">
            {title}
            {changed && <span className="chip chip-warning text-sm font-semibold tracking-normal">Sin guardar</span>}
          </h2>
          {hint && <p className="m-0 text-sm text-[var(--color-text-muted)]">{hint}</p>}
        </div>
        {aside}
      </div>
      {bare ? (
        <div className={cn("min-w-0 rounded-xl", changed && "outline-2 outline-offset-4 outline-[var(--color-warning)]")}>{children}</div>
      ) : (
        <div className={cn("card grid min-w-0 gap-4 p-4 sm:p-5", changed && "outline-2 outline-offset-2 outline-[var(--color-warning)]")}>{children}</div>
      )}
    </section>
  );
}

/**
 * La página de un producto (crear o editar): se adapta a cómo se vende y a lo que el negocio eligió mostrar.
 * A la izquierda, las secciones; a la derecha, cómo se ve en el catálogo, en vivo. Al crear, lo escrito queda como
 * borrador en este equipo hasta guardar (scripts/drafts.ts).
 */
export default function ProductEditor({
  businessId,
  kind,
  config,
  categories,
  catalog,
  branches,
  product,
  combo = false,
  comboSeed = [],
  limits,
  catalogHref,
  planHref,
  invoicing = false,
}: {
  businessId: string;
  kind: BusinessKind;
  config: ProductFormConfig;
  categories: Category[];
  catalog: CatalogEntry[];
  branches: Branch[];
  product?: CatalogEntry;
  combo?: boolean;
  comboSeed?: string[];
  limits: Pick<PlanLimits, "stock" | "bulk">;
  catalogHref: string;
  planHref: string;
  /** El negocio tiene NIT (Configuración › Facturación): muestra «Datos para factura». */
  invoicing?: boolean;
}) {
  const formRef = useRef<HTMLFormElement>(null);
  const [mode, setMode] = useState<SaleMode>(() => (combo ? "combo" : saleMode(product, kind, config.defaultMode)));
  const isCombo = mode === "combo";
  const creating = !product;
  const withStock = limits.stock;
  // Producto nuevo: se vende desde ya en las sucursales marcadas (todas, salvo las que se desmarquen).
  const [off, setOff] = useState<Set<string>>(new Set());
  // Antes de la primera lectura del formulario: todas las sucursales marcadas y sin precio, como arranca.
  const [snap, setSnap] = useState<Snapshot>({
    name: product?.name ?? "",
    categoryId: product?.categoryId ?? "",
    branches: branches.map((b) => ({ id: b.id, on: true, price: "", stock: "" })),
  });
  const sync = () => {
    if (formRef.current) setSnap(read(formRef.current, branches));
  };
  // Al cambiar el tipo aparecen y se van campos: la vista previa se vuelve a leer.
  useEffect(sync, [mode]);

  // Cambios sin guardar, por sección: cómo está cada una contra cómo estaba la primera vez que se vio con este tipo
  // de venta (al cambiar el tipo aparecen campos nuevos, que no son cambios). El tipo de venta se compara aparte.
  const [dirty, setDirty] = useState<{ id: string; title: string }[]>([]);
  const baseline = useRef(new Map<string, string>());
  const initialMode = useRef(mode);
  const modeRef = useRef(mode);
  modeRef.current = mode;
  const checkDirty = useRef(() => {});
  checkDirty.current = () => {
    const form = formRef.current;
    if (!form) return;
    const found: { id: string; title: string }[] = [];
    for (const el of form.querySelectorAll<HTMLElement>("[data-section]")) {
      const id = el.dataset.section!;
      const key = `${modeRef.current}:${id}`;
      const now = fingerprint(el);
      if (!baseline.current.has(key)) baseline.current.set(key, now);
      const changed = id === "mode" ? modeRef.current !== initialMode.current : baseline.current.get(key) !== now;
      if (changed) found.push({ id, title: el.querySelector("h2")?.firstChild?.textContent ?? id });
    }
    setDirty((prev) => (prev.map((d) => d.id).join() === found.map((d) => d.id).join() ? prev : found));
  };
  // Al escribir (input/change), al restablecer y cuando aparecen o se van campos (quitar la foto, un producto del
  // combo): la mutación del DOM lo cubre aunque no haya evento.
  useEffect(() => {
    const form = formRef.current!;
    const run = () => checkDirty.current();
    const later = () => setTimeout(run);
    const observer = new MutationObserver(run);
    observer.observe(form, { subtree: true, childList: true, attributes: true, attributeFilter: ["value"] });
    form.addEventListener("input", run);
    form.addEventListener("change", run);
    form.addEventListener("reset", later);
    run();
    return () => {
      observer.disconnect();
      form.removeEventListener("input", run);
      form.removeEventListener("change", run);
      form.removeEventListener("reset", later);
    };
  }, []);
  useEffect(() => checkDirty.current(), [mode]);

  // Al crear, lo escrito queda como borrador hasta guardar; la foto y lo que incluye un combo no se guardan.
  const draft = creating ? draftKey("product", businessId, combo ? "combo" : "new") : undefined;
  useEffect(() => (draft && formRef.current ? keepDraft(formRef.current, draft) : undefined), [draft]);

  const another = useRef(false);
  const [lastAdded, setLastAdded] = useState("");
  const leave = (message?: string) => {
    // Sin recargar: el menú lateral queda y el aviso sale ya en el catálogo.
    void navigate(catalogHref).then(() => message && toast(message, "success"));
  };
  const save = useActionForm(
    (form) => actions.saveProduct(form) as never,
    () => {
      if (draft) clearDraft(draft);
      const name = snap.name;
      if (another.current) return startAnother(name);
      leave(
        product ? `Cambios de «${name}» guardados.`
        : isCombo ? `El combo «${name}» se armó.`
        : snap.branches.some((b) => b.on) && branches.length ? `«${name}» se agregó y ya se puede vender.`
        : `«${name}» se agregó al catálogo.`,
      );
    },
    // El aviso lo muestra el catálogo al volver; con «Guardar y agregar otro», el aviso en línea.
    () => undefined,
  );

  // Foto: se achica al elegirla y se revisa antes de subir (el servidor rechazaría un archivo inválido).
  const [preview, setPreview] = useState(product?.image);
  const [previewCombo, setPreviewCombo] = useState(false);
  const [removeImage, setRemoveImage] = useState(false);
  const [photoName, setPhotoName] = useState("");
  const [fileError, setFileError] = useState("");
  const [shrinking, setShrinking] = useState(false);
  const imageError = fileError || save.errors.image;

  function startAnother(name: string) {
    const form = formRef.current!;
    const category = (form.elements.namedItem("categoryId") as HTMLInputElement).value;
    form.reset();
    (form.elements.namedItem("categoryId") as HTMLInputElement).value = category;
    if (preview?.startsWith("blob:")) URL.revokeObjectURL(preview);
    setPreview(undefined);
    setPhotoName("");
    setFileError("");
    setOff(new Set());
    setLastAdded(name);
    sync();
    (form.elements.namedItem("name") as HTMLInputElement).focus();
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  async function cancel() {
    if (draft && hasDraft(draft)) {
      if (!(await confirmDiscard())) return;
      clearDraft(draft);
    }
    leave();
  }

  async function remove() {
    if (!product || !(await confirmDialog(`¿Borrar «${product.name}» del catálogo? Se quita de todas las sucursales.`, { confirmLabel: "Borrar", danger: true }))) return;
    const form = new FormData();
    form.set("id", product.id);
    const { error } = await safeAction(() => actions.deleteProduct(form));
    if (error) return save.setMessage(error.message);
    leave(`«${product.name}» se borró del catálogo.`);
  }

  // Una sección oculta por el negocio se muestra igual si este producto ya tiene ese dato.
  const hidden = new Set<ProductSection>(config.hidden ?? []);
  const fields = config.fields ?? [];
  const shows = (section: ProductSection, has: boolean) => !hidden.has(section) || has;
  const showPhoto = shows("photo", Boolean(product?.image));
  const showBarcode = !isCombo && shows("barcode", Boolean(product?.barcode));
  const showDescription = shows("description", Boolean(product?.description));
  const showExtra = fields.length > 0 && shows("extra", Object.keys(product?.attributes ?? {}).length > 0);
  const hasFiscal = Boolean(product?.sinActivityCode || product?.sinProductCode || product?.sinUnitCode);
  const showFiscal = (invoicing || hasFiscal) && shows("fiscal", hasFiscal);

  // Dónde se vende: al crear, todas las sucursales (con casilla); al editar, donde ya se vende.
  const placing = creating && !isCombo && branches.length > 0;
  const soldIn = product?.soldIn ?? [];
  const priced = mode !== "free";
  const stocked = mode === "stock";
  const dropsStock = !creating && !isCombo && withStock && !stocked && soldIn.some((s) => s.stock !== null);
  const dropConfirmed = useRef(false);

  /** Copia el precio de la primera sucursal marcada a las demás. */
  function samePrice() {
    const form = formRef.current!;
    const inputs = [...form.querySelectorAll<HTMLInputElement>("input[data-branch-price]:not(:disabled)")];
    const first = inputs.find((i) => i.value)?.value;
    if (!first) return;
    for (const input of inputs) input.value = first;
    form.dispatchEvent(new Event("input", { bubbles: true }));
  }

  // Vista previa: la misma tarjeta del catálogo, con lo que va escrito.
  const categoryIndex = categories.findIndex((c) => c.id === snap.categoryId);
  const color = categoryIndex >= 0 ? colorOf(categoryIndex) : "var(--color-text-subtle)";
  const rows = placing
    ? branches.flatMap((b, i) => {
        const s = snap.branches[i];
        return s?.on ? [{ branchId: b.id, branch: b.name, price: priced && s.price ? Number(s.price) : null, stock: stocked && withStock && s.stock ? Number(s.stock) : null }] : [];
      })
    : soldIn.map((s) => {
        const typed = snap.branches.find((b) => b.id === s.branchId);
        const initial = typed?.stock ? Number(typed.stock) : null;
        return { branchId: s.branchId, branch: s.branch, price: priced && typed?.price ? Number(typed.price) : null, stock: stocked ? (s.stock ?? initial) : null };
      });
  const previewItem: CatalogEntry = {
    id: product?.id ?? "preview",
    name: snap.name || (isCombo ? "Nombre del combo" : "Nombre del producto"),
    categoryId: snap.categoryId || undefined,
    category: categories[categoryIndex]?.name,
    extraCategoryIds: [],
    image: removeImage ? undefined : preview,
    attributes: {},
    components: isCombo ? product?.components : undefined,
    soldIn: rows.map((r) => ({ branchId: r.branchId, branch: r.branch, price: r.price, stock: r.stock, minStock: null, low: false })),
  };
  const where = rows.length ? `Se vende en ${rows.map((r) => r.branch).join(", ")}` : creating && !isCombo ? "Todavía no se vende en ninguna sucursal" : "";
  const how = isCombo ? "El stock sale de los productos que incluye" : mode === "free" ? "El precio se escribe al vender" : mode === "open" ? "Sin control de stock" : withStock ? "Con control de stock" : "Stock: plan Caja";
  const firstPrice = rows.find((r) => r.price !== null)?.price;

  const dirtyIds = new Set(dirty.map((d) => d.id));

  const modes = product ? (isCombo ? [] : MODES) : [...MODES, { value: "combo" as const, label: "Combo", hint: "Varios productos a un precio" }];

  return (
    <form
      ref={formRef}
      className="grid min-w-0 gap-8 [&_*]:scroll-mb-24"
      onInput={sync}
      onChange={sync}
      onSubmit={(e) => {
        if (shrinking) return e.preventDefault();
        // Dejar de controlar el stock borra el conteo de cada sucursal: se confirma antes.
        if (dropsStock && !dropConfirmed.current) {
          e.preventDefault();
          const submitter = (e.nativeEvent as SubmitEvent).submitter;
          void confirmDialog(`«${product!.name}» dejará de controlar el stock en todas sus sucursales y se pierde lo que tienen contado. ¿Seguir?`, { confirmLabel: "Dejar de controlar", danger: true }).then((ok) => {
            if (!ok) return;
            dropConfirmed.current = true;
            formRef.current?.requestSubmit(submitter);
          });
          return;
        }
        dropConfirmed.current = false;
        another.current = Boolean((e.nativeEvent as SubmitEvent).submitter?.hasAttribute("data-another"));
        save.onSubmit(e);
      }}
      noValidate
    >
      <input type="hidden" name="businessId" value={businessId} />
      {product && <input type="hidden" name="id" value={product.id} />}

      {/* Celular: la vista previa en una fila, arriba, para ver el resultado sin bajar hasta el final. */}
      <div className="flex min-w-0 items-center gap-3 rounded-lg bg-[var(--color-surface-muted)] p-3 lg:hidden" aria-hidden="true">
        <span className="relative grid size-14 shrink-0 place-items-center overflow-hidden rounded-md" style={{ background: `color-mix(in srgb, ${color} 12%, var(--color-surface))`, color }}>
          {previewItem.image ? <img src={previewItem.image} alt="" className="size-full object-cover" /> : <Package className="size-6" strokeWidth={1.5} />}
        </span>
        <span className="grid min-w-0">
          <span className="truncate font-bold">{previewItem.name}</span>
          <span className="truncate text-sm text-[var(--color-text-muted)]">
            {firstPrice != null ? <span className="num">{formatBs(firstPrice)}</span> : how}
            {rows.length > 0 && ` · ${rows.length === 1 ? rows[0].branch : `${rows.length} sucursales`}`}
          </span>
        </span>
      </div>

      <div className="grid min-w-0 items-start gap-8 lg:grid-cols-[minmax(0,1fr)_19rem]">
        <div className="grid min-w-0 gap-8">
          {lastAdded && (
            <p className="notice m-0 flex items-center gap-2 bg-[var(--color-income-soft)] font-semibold text-[var(--color-income)]" role="status">
              <CircleCheck className="size-5 shrink-0" aria-hidden="true" />
              «{lastAdded}» se agregó al catálogo. Sigue con el próximo.
            </p>
          )}

          {modes.length > 0 && (
            <Section
              dirty={dirtyIds}
              id="mode"
              title="¿Cómo se vende?"
              hint={product ? "Cambia los campos de abajo. Las entradas, mermas y ajustes de stock se anotan en el inventario de cada sucursal." : "La página muestra solo lo que sirve para ese tipo."}
              aside={<ProductFormSettings businessId={businessId} config={config} />}
              bare
            >
              {/* Control segmentado: una sola pieza, la opción elegida se levanta; su explicación va debajo. */}
              <div className="grid min-w-0 gap-2">
                <div
                  role="radiogroup"
                  aria-labelledby="mode-title"
                  aria-describedby="mode-hint"
                  className="grid min-w-0 grid-cols-2 gap-1 rounded-xl bg-[var(--color-surface-muted)] p-1 sm:flex"
                >
                  {modes.map((m) => {
                    const Icon = MODE_ICONS[m.value];
                    const segment = "flex min-h-11 min-w-0 flex-1 items-center justify-center gap-2 rounded-lg px-3 text-center font-semibold transition-[background-color,color,box-shadow] duration-150 motion-reduce:transition-none";
                    if (m.value === "combo" && !limits.bulk) {
                      return (
                        <button key={m.value} type="button" onClick={() => setPreviewCombo(true)} className={cn(segment, "cursor-pointer text-[var(--color-text-muted)] hover:text-[var(--color-text)]")} aria-label="Combo: del plan Caja. Ver cómo es">
                          <Icon className="size-4 shrink-0" strokeWidth={1.75} aria-hidden="true" />
                          {m.label}
                          <Lock className="size-3.5 shrink-0" strokeWidth={1.75} aria-hidden="true" />
                        </button>
                      );
                    }
                    return (
                      <label
                        key={m.value}
                        className={cn(
                          segment,
                          "group cursor-pointer text-[var(--color-text-muted)] hover:bg-[var(--color-surface-hover)] hover:text-[var(--color-text)] has-[:checked]:bg-[var(--color-surface)] has-[:checked]:text-[var(--color-text)] has-[:checked]:font-bold has-[:checked]:shadow-[var(--shadow-sm)] has-[:checked]:ring-1 has-[:checked]:ring-[var(--color-border-strong)] has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-[var(--color-focus)]",
                        )}
                      >
                        <input type="radio" name="saleMode" value={m.value} checked={mode === m.value} onChange={() => setMode(m.value)} className="sr-only" />
                        <Icon className="size-4 shrink-0 group-has-[:checked]:text-[var(--color-primary)]" strokeWidth={1.75} aria-hidden="true" />
                        <span className="truncate">{m.label}</span>
                      </label>
                    );
                  })}
                </div>
                <p id="mode-hint" className="m-0 text-sm text-[var(--color-text-muted)]" aria-live="polite">
                  {modes.find((m) => m.value === mode)?.hint}
                </p>
              </div>
            </Section>
          )}

          <Section dirty={dirtyIds} id="basics" title="Lo básico" aside={modes.length === 0 ? <ProductFormSettings businessId={businessId} config={config} /> : undefined}>
            <Field id="product-name" label="Nombre" error={save.errors.name}>
              <input
                id="product-name"
                name="name"
                className="input"
                defaultValue={product?.name}
                required
                maxLength={80}
                placeholder={isCombo ? "Ej.: Combo desayuno" : kind === "restaurante" ? "Ej.: Silpancho" : kind === "ropa" ? "Ej.: Chamarra de jean" : "Ej.: Leche entera 1 L"}
              />
            </Field>
            <Field id="product-category" label="Categoría">
              <SelectMenu
                id="product-category"
                name="categoryId"
                defaultValue={product?.categoryId ?? ""}
                placeholder="Sin categoría"
                searchPlaceholder="Buscar categoría"
                noun="categorías"
                options={[
                  { value: "", label: "Sin categoría", color: null },
                  ...categories.map((c, i) => ({ value: c.id, label: c.name, color: colorOf(i) })),
                ]}
                renderOption={(o) => (
                  <span className="flex min-w-0 items-center gap-2">
                    {/* El mismo punto de color que las píldoras del catálogo; «Sin categoría», con un anillo vacío. */}
                    <span
                      className={cn("size-2.5 shrink-0 rounded-full", !o.color && "border border-[var(--color-border-strong)]")}
                      style={o.color ? { background: o.color } : undefined}
                      aria-hidden="true"
                    />
                    <span className={cn("truncate", !o.color && "text-muted-foreground")}>{o.label}</span>
                  </span>
                )}
              />
            </Field>
            {/* Otras categorías: aparece también en sus filtros. La principal es la de los gráficos y reportes. */}
            {categories.length > 1 && (
              <fieldset className="grid min-w-0 gap-1">
                <legend className="mb-1 text-sm font-semibold">Otras categorías (opcional)</legend>
                <p className="field-hint m-0 mb-1">También aparece al filtrar por estas. Las ventas cuentan solo en la principal.</p>
                {categories.map((c, i) => (
                  <label key={c.id} className={cn("flex min-h-11 cursor-pointer items-center gap-3 text-sm", c.id === snap.categoryId && "cursor-default text-muted-foreground")}>
                    <input
                      type="checkbox"
                      name="extraCategoryIds"
                      value={c.id}
                      defaultChecked={product?.extraCategoryIds.includes(c.id)}
                      disabled={c.id === snap.categoryId}
                      className="size-5 shrink-0"
                    />
                    <span className="size-2.5 shrink-0 rounded-full" style={{ background: colorOf(i) }} aria-hidden="true" />
                    {c.name}
                    {c.id === snap.categoryId && <span className="text-xs">(principal)</span>}
                  </label>
                ))}
              </fieldset>
            )}
          </Section>

          {isCombo && (
            <Section dirty={dirtyIds} id="combo" title="Qué incluye" hint="Al venderlo se descuenta el stock de cada producto.">
              <ComboFields catalog={catalog} branches={branches} product={product} initial={comboSeed} errors={save.errors} />
            </Section>
          )}

          {!isCombo && (placing || soldIn.length > 0) && (
            <Section
              dirty={dirtyIds}
              id="where"
              title={placing ? "Dónde se vende" : "Precio en cada sucursal"}
              hint={
                (!priced ? "Quien vende escribe el precio en cada venta." : placing ? "Sin precio, quien vende lo escribe en cada venta." : "Déjalo vacío para que quien vende escriba el precio.") +
                (stocked && withStock && (placing || soldIn.some((s) => s.stock === null)) ? " Si alguien más trabaja en la sucursal, el stock entra cuando confirma que le llegó." : "")
              }
              aside={
                priced && (placing ? branches.length : soldIn.length) > 1 ? (
                  <Button type="button" variant="ghost" className="h-11" onClick={samePrice}>
                    <Copy />
                    Mismo precio en todas
                  </Button>
                ) : undefined
              }
            >
              {placing &&
                branches.map((b) => {
                  const on = !off.has(b.id);
                  return (
                    <div key={b.id} className="grid min-w-0 gap-2 border-b border-[var(--color-border)] pb-4 last:border-0 last:pb-0">
                      <label className="flex min-h-11 cursor-pointer items-center gap-3 font-semibold">
                        <input
                          id={`sell-${b.id}`}
                          type="checkbox"
                          name="priceBranch"
                          value={b.id}
                          checked={on}
                          onChange={(e) => setOff((s) => { const next = new Set(s); e.target.checked ? next.delete(b.id) : next.add(b.id); return next; })}
                          className="size-5 shrink-0"
                        />
                        Vender en {b.name}
                      </label>
                      {/* Deshabilitados no se envían: sucursal, precio y stock siguen en el mismo orden (ver saveProduct). */}
                      {on && (priced || (stocked && withStock)) && (
                        <div className={cn("grid min-w-0 gap-3 sm:pl-8", priced && stocked && withStock ? "grid-cols-2 sm:grid-cols-3" : "sm:max-w-xs")}>
                          {priced ? (
                            <Field id={`price-${b.id}`} label="Precio">
                              <MoneyInput id={`price-${b.id}`} data-branch-price name="price" placeholder="Al vender" />
                            </Field>
                          ) : null}
                          {stocked && withStock && (
                            <>
                              <Field id={`stock-${b.id}`} label="Stock inicial">
                                <input id={`stock-${b.id}`} name="stock" type="number" inputMode="numeric" step="1" min="0" required className="input num" placeholder="0" />
                              </Field>
                              <Field id={`min-${b.id}`} label="Mínimo">
                                <input id={`min-${b.id}`} name="minStock" type="number" inputMode="numeric" step="1" min="0" className="input num" placeholder="0" />
                              </Field>
                            </>
                          )}
                        </div>
                      )}
                      {/* Precio al vender: la sucursal va sin precio fijo, pero cada sucursal necesita su lugar en la lista. */}
                      {on && !priced && <input type="hidden" name="price" value="" />}
                    </div>
                  );
                })}
              {!placing &&
                soldIn.map((s) => (
                  <div key={s.branchId} className={cn(stocked && withStock && "grid min-w-0 grid-cols-2 items-end gap-3")}>
                    <input type="hidden" name="priceBranch" value={s.branchId} />
                    {priced ? (
                      <Field id={`price-${s.branchId}`} label={s.branch}>
                        <MoneyInput
                          id={`price-${s.branchId}`}
                          data-branch-price
                          name="price"
                          defaultValue={s.price ?? undefined}
                          placeholder="Al vender"
                        />
                      </Field>
                    ) : (
                      <>
                        <input type="hidden" name="price" value="" />
                        <p className="m-0 flex min-h-11 items-center justify-between gap-3 text-sm">
                          <span className="font-semibold">{s.branch}</span>
                          <span className="text-[var(--color-text-muted)]">Precio al vender</span>
                        </p>
                      </>
                    )}
                    {/* Con stock: donde todavía no se controla, pide el inicial; donde ya se controla, solo lo muestra. */}
                    {stocked &&
                      withStock &&
                      (s.stock === null ? (
                        <Field id={`stock-${s.branchId}`} label={priced ? "Stock inicial" : `Stock inicial en ${s.branch}`}>
                          <input id={`stock-${s.branchId}`} name="stock" type="number" inputMode="numeric" step="1" min="0" required className="input num" placeholder="0" />
                        </Field>
                      ) : (
                        <p className="m-0 flex min-h-11 items-center text-sm text-[var(--color-text-muted)]">
                          <input type="hidden" name="stock" value="" />
                          Stock: <span className="num ml-1 font-semibold text-[var(--color-text)]">{s.stock}</span>
                        </p>
                      ))}
                  </div>
                ))}
              {stocked && !withStock && (
                <p className="field-hint m-0">
                  El control de stock es del plan Caja: por ahora se vende sin tope.{" "}
                  <a href={planHref} className="underline underline-offset-2">
                    Ver planes
                  </a>
                </p>
              )}
              {(save.errors.price || save.errors.stock || save.errors.minStock) && (
                <p className="field-error m-0">{save.errors.price || save.errors.stock || save.errors.minStock}</p>
              )}
            </Section>
          )}

          {showPhoto && (
            <Section dirty={dirtyIds} id="photo" title="Foto" hint="Opcional. JPG, PNG o WebP; la achicamos al subirla.">
              <Field id="product-image" label="Foto del producto" error={imageError}>
                <div className="flex min-w-0 items-center gap-3">
                  <span className="grid size-20 shrink-0 place-items-center overflow-hidden rounded-lg bg-[var(--color-surface)] text-[var(--color-text-muted)]">
                    {preview && !removeImage ? <img src={preview} alt="" decoding="async" className="size-full object-cover" /> : <ImagePlus className="size-6" aria-hidden="true" />}
                  </span>
                  <div className="min-w-0 flex-1">
                    <FilePicker
                      id="product-image"
                      name="image"
                      accept={IMAGE_TYPES.join(",")}
                      icon={<ImagePlus />}
                      label={preview && !removeImage ? "Cambiar foto" : "Elegir foto"}
                      hint="Desde la galería o la cámara."
                      fileName={photoName}
                      aria-invalid={imageError ? true : undefined}
                      aria-describedby={imageError ? "product-image-error" : undefined}
                      onChange={async (e) => {
                        const input = e.target;
                        setShrinking(true);
                        const file = await shrinkInput(input, 640);
                        setShrinking(false);
                        const problem =
                          file && !IMAGE_TYPES.includes(file.type) ? "Elige una foto JPG, PNG o WebP."
                          : file && file.size > 2 * 1024 * 1024 ? "La foto pesa más de 2 MB. Elige una más liviana."
                          : "";
                        setFileError(problem);
                        setPhotoName(file && !problem ? file.name : "");
                        if (problem) input.value = "";
                        setRemoveImage(false);
                        if (preview?.startsWith("blob:")) URL.revokeObjectURL(preview);
                        setPreview(file && !problem ? URL.createObjectURL(file) : product?.image);
                      }}
                    />
                  </div>
                </div>
                {product?.image && !removeImage && (
                  <button
                    type="button"
                    className="justify-self-start text-sm font-semibold text-[var(--color-primary)] underline-offset-4 hover:underline"
                    onClick={() => {
                      setRemoveImage(true);
                      document.getElementById("product-image")?.focus();
                    }}
                  >
                    Quitar foto
                  </button>
                )}
                {removeImage && <input type="hidden" name="removeImage" value="true" />}
              </Field>
            </Section>
          )}

          {(showBarcode || showDescription) && (
            <Section dirty={dirtyIds} id="details" title="Detalles">
              {showBarcode && (
                <Field id="product-barcode" label="Código de barras" hint="Opcional. Escanéalo con un lector o con la cámara." error={save.errors.barcode}>
                  <div className="flex min-w-0 gap-2">
                    <input
                      id="product-barcode"
                      name="barcode"
                      className="input num min-w-0 flex-1"
                      inputMode="numeric"
                      autoComplete="off"
                      defaultValue={product?.barcode}
                      maxLength={14}
                      aria-invalid={save.errors.barcode ? true : undefined}
                      aria-describedby={save.errors.barcode ? "product-barcode-error" : "product-barcode-hint"}
                    />
                    <ScanBarcode
                      onScan={(code) => {
                        const input = formRef.current?.elements.namedItem("barcode") as HTMLInputElement | null;
                        if (input) input.value = code;
                        input?.dispatchEvent(new Event("input", { bubbles: true }));
                        input?.focus();
                      }}
                    />
                  </div>
                </Field>
              )}
              {showDescription && (
                <Field id="product-description" label="Descripción" hint="Opcional. Hasta 500 caracteres: se ve al abrir el producto." error={save.errors.description}>
                  <textarea
                    id="product-description"
                    name="description"
                    className="input min-h-24 py-2"
                    rows={3}
                    maxLength={500}
                    defaultValue={product?.description}
                    placeholder={kind === "ropa" ? "Ej.: Talla M, 100% algodón. Lavar en frío." : kind === "restaurante" ? "Ej.: Con arroz, papa y ensalada." : "Ej.: Caja de 12 unidades."}
                  />
                </Field>
              )}
            </Section>
          )}

          {showExtra && (
            <Section dirty={dirtyIds} id="extra" title="Más datos" hint="Los campos propios de tu negocio. Se cambian en «Personalizar».">
              <div className="grid min-w-0 gap-4 sm:grid-cols-2">
                {fields.map((f) => {
                  const id = `attr-${f.id}`;
                  const value = product?.attributes[f.id] ?? "";
                  return (
                    <div key={f.id}>
                      <input type="hidden" name="attrId" value={f.id} />
                      <Field id={id} label={f.label}>
                        {f.kind === "select" ? (
                          <SelectMenu
                            id={id}
                            name="attrValue"
                            defaultValue={value}
                            placeholder="Sin elegir"
                            searchPlaceholder={`Buscar ${f.label.toLowerCase()}`}
                            keepOrder
                            options={[
                              { value: "", label: "Sin elegir" },
                              // Un valor que ya no está en la lista se conserva hasta que se cambie.
                              ...[...(f.options ?? []), ...(value && !f.options?.includes(value) ? [value] : [])].map((o) => ({ value: o, label: o })),
                            ]}
                          />
                        ) : (
                          <input
                            id={id}
                            name="attrValue"
                            className={cn("input", f.kind === "number" && "num")}
                            type={f.kind === "number" ? "number" : "text"}
                            inputMode={f.kind === "number" ? "decimal" : undefined}
                            step={f.kind === "number" ? "any" : undefined}
                            maxLength={120}
                            defaultValue={value}
                          />
                        )}
                      </Field>
                    </div>
                  );
                })}
              </div>
              {save.errors.attributes && <p className="field-error m-0">{save.errors.attributes}</p>}
            </Section>
          )}

          {showFiscal && (
            <Section dirty={dirtyIds} id="fiscal" title="Datos para factura" hint="Los códigos del SIN con los que facturas este producto. Los ves en el Portal Web del SIN, en sus catálogos.">
              <input type="hidden" name="fiscal" value="true" />
              <div className="grid min-w-0 gap-4 sm:grid-cols-3">
                <Field id="product-sin-activity" label="Actividad económica" hint="Código de tu actividad." error={save.errors.sinActivityCode}>
                  <input id="product-sin-activity" name="sinActivityCode" className="input num" inputMode="numeric" autoComplete="off" maxLength={10} defaultValue={product?.sinActivityCode} />
                </Field>
                <Field id="product-sin-product" label="Código de producto SIN" hint="Del catálogo de productos." error={save.errors.sinProductCode}>
                  <input id="product-sin-product" name="sinProductCode" className="input num" inputMode="numeric" autoComplete="off" maxLength={10} defaultValue={product?.sinProductCode} />
                </Field>
                <Field id="product-sin-unit" label="Unidad de medida" hint="Su código en el SIN." error={save.errors.sinUnitCode}>
                  <input id="product-sin-unit" name="sinUnitCode" className="input num" inputMode="numeric" autoComplete="off" maxLength={5} defaultValue={product?.sinUnitCode?.toString()} />
                </Field>
              </div>
            </Section>
          )}

          {save.message && (
            <p className="notice notice-error m-0" role="alert">
              {save.message}
            </p>
          )}

          {/* Con cambios sin guardar, dice en qué secciones están (cada una lleva además su etiqueta «Sin guardar» y
              un contorno) y lleva a cada una. */}
          {dirty.length > 0 && (
            <p className="notice m-0 flex flex-wrap items-center gap-x-2 gap-y-1 bg-[var(--color-warning-soft)] text-[var(--color-warning)]" role="status">
              <CircleDot className="size-4 shrink-0" aria-hidden="true" />
              <span>
                {creating ? "Sin guardar todavía:" : "Cambios sin guardar en"}{" "}
                {dirty.map((d, i) => (
                  <span key={d.id}>
                    {i > 0 && (i === dirty.length - 1 ? " y " : ", ")}
                    <a href={`#section-${d.id}`} className="font-semibold text-inherit underline underline-offset-2">
                      {d.title}
                    </a>
                  </span>
                ))}
                .
              </span>
            </p>
          )}
        </div>

        {/* Escritorio: la tarjeta del catálogo tal como queda, en vivo, al lado de lo que se escribe. */}
        <aside className="sticky top-4 grid min-w-0 gap-3 max-lg:hidden" aria-labelledby="preview-title">
          <p id="preview-title" className="m-0 text-sm font-semibold text-[var(--color-text-muted)]">
            Así se ve en el {kind === "restaurante" ? "menú" : "catálogo"}
          </p>
          <div className="pointer-events-none" aria-hidden="true" inert>
            <ProductCard product={previewItem} category={categories[categoryIndex] ?? null} color={color} categories={categories} />
          </div>
          <ul className="m-0 grid list-none gap-1 p-0 text-sm">
            <li>{how}</li>
            {where && <li className="text-[var(--color-text-muted)]">{where}</li>}
          </ul>

        </aside>
      </div>

      {/* Barra de acciones de la página: de borde a borde del panel, pegada abajo mientras se baja (Guardar siempre a
          mano en el celular) y, al final, en su lugar. El margen negativo de abajo se come el padding de <main>
          (3rem; 2rem a ≤768px) para que quede al ras del borde; en escritorio <main> es el que desplaza y sticky
          respeta su padding, así que bottom también lo descuenta. Borrar va aparte, a la izquierda. */}
      <div className="sticky bottom-0 z-10 min-[769px]:-bottom-12 -mx-[var(--main-pad)] -mb-12 flex min-w-0 items-center gap-2 border-t border-[var(--color-border)] bg-[var(--color-surface)] px-[var(--main-pad)] pt-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] max-[769px]:-mb-8">
        {product && (
          <Button type="button" variant="ghost" className="h-11 text-destructive hover:text-destructive max-sm:w-11 max-sm:px-0" onClick={remove}>
            <Trash2 strokeWidth={1.75} aria-hidden="true" />
            <span className="max-sm:sr-only">Borrar producto</span>
          </Button>
        )}
        <div className="ml-auto flex min-w-0 items-center gap-2">
          <Button type="button" variant="outline" className="h-11" onClick={cancel}>
            Cancelar
          </Button>
          {creating && !isCombo && (
            <Button type="submit" variant="outline" className="h-11" data-another {...save.submitProps} {...(shrinking && { "aria-disabled": true, "aria-busy": true })}>
              <span className="sm:hidden">Guardar y otro</span>
              <span className="max-sm:hidden">Guardar y agregar otro</span>
            </Button>
          )}
          <Button type="submit" className="h-11" {...save.submitProps} {...(shrinking && { "aria-disabled": true, "aria-busy": true })}>
            {save.busy ? "Guardando…" : product ? "Guardar cambios" : isCombo ? "Armar combo" : "Guardar"}
          </Button>
        </div>
      </div>
      {previewCombo && <PaidPreview feature="combo" planHref={planHref!} onClose={() => setPreviewCombo(false)} />}
    </form>
  );
}
