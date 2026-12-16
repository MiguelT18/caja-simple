// Formularios de /app que guardan con Astro Actions, sin recargar a ciegas.
//   <form data-action="openShift">        → llama a actions.openShift(new FormData(form))
//   data-redirect="/app/{slug}"           → al guardar, va ahí ({campo} sale de la respuesta); si no, cambia solo las
//                                          regiones [data-region] de la página (scripts/refresh.ts)
//   data-refresh="totales tabla"         → solo esas regiones («none»: ninguna); data-reload → recarga entera (cuando cambia el Sidebar)
//   <p class="notice" data-form-notice>   → donde se muestra el error general; sin él, sale en un toast
//                                          (y si el formulario está en un diálogo, el diálogo se cierra antes)
//   <p class="field-error" id="<name>-error"> → errores de cada campo
//   data-confirm="¿…?" data-confirm-label="Quitar" data-danger → pide confirmación en un diálogo (scripts/dialogs.ts)
//   data-track-changes                  → «Guardar» deshabilitado sin cambios, [data-change-status] con el estado,
//                                          evento «formchange» ({ dirty }) y aviso al salir con cambios
//   data-success="Cambios guardados."    → al guardar, lo muestra en un toast (si la Action devuelve
//                                          { toast: { message, tone } }, se muestra ese en su lugar)
//   data-reset                           → al guardar, el formulario queda vacío (p. ej., Ayuda y comentarios)
//   data-draft                           → lo escrito se guarda en localStorage hasta guardar (scripts/drafts.ts);
//                                          «Cancelar» de su diálogo pregunta antes de descartarlo
// Diálogos: <button data-open-dialog="id"> abre <dialog id="id" class="modal">; [data-close-dialog] lo cierra.
import { actions, isInputError } from "astro:actions";
import { isBusy, setBusy } from "./busy";
import { confirmDialog, flashToast, toast } from "./dialogs";
import { clearDraft, confirmDiscard, formDraftKey, hasDraft, keepDraft } from "./drafts";
import { navigate } from "astro:transitions/client";
import { onRegions, refreshRegions } from "./refresh";
import { reportOffline } from "./sale-sync";

type ActionFn = (input: FormData) => Promise<{ data?: Record<string, unknown>; error?: Error & { code?: string } }>;

// En captura: antes que el ClientRouter, que si no enviaría el formulario como una navegación.
document.addEventListener("submit", async (event) => {
  const form = event.target;
  if (!(form instanceof HTMLFormElement) || !form.dataset.action) return;
  event.preventDefault();

  const action = (actions as unknown as Record<string, ActionFn>)[form.dataset.action];
  const notice = form.querySelector<HTMLElement>("[data-form-notice]");
  const submit = form.querySelector<HTMLButtonElement>("button[type=submit]");
  if (isBusy(submit)) return;
  const confirmText = form.dataset.confirm;
  if (confirmText && !(await confirmDialog(confirmText, { confirmLabel: form.dataset.confirmLabel, danger: "danger" in form.dataset }))) return;

  for (const el of form.querySelectorAll<HTMLElement>(".field-error")) el.textContent = "";
  for (const el of form.querySelectorAll("[aria-invalid]")) el.removeAttribute("aria-invalid");
  if (notice) notice.textContent = "";
  setBusy(submit, true);

  let result: Awaited<ReturnType<ActionFn>>;
  try {
    result = await action(new FormData(form));
  } catch {
    reportOffline();
    result = { error: new Error("Sin conexión: esto no se guardó. Vuelve a intentarlo cuando vuelva internet.") };
  }
  const { data, error } = result;
  if (!error) {
    unsaved.delete(form);
    if ("draft" in form.dataset) clearDraft(formDraftKey(form));
    const target = form.dataset.redirect?.replace(/\{(\w+)\}/g, (_, key) => String(data?.[key] ?? ""));
    // data-reload recarga entera (cambió el menú lateral o la sesión); data-redirect navega sin tocar el menú.
    if ("reload" in form.dataset) {
      if (form.dataset.success) flashToast(form.dataset.success);
      return target ? window.location.assign(new URL(target, location.href)) : window.location.reload();
    }
    if (target) {
      await navigate(new URL(target, location.href).href);
      if (form.dataset.success) toast(form.dataset.success, "success");
      return;
    }
    // Sin recargar: se cierra el diálogo y se cambian solo las regiones con datos nuevos.
    form.closest("dialog")?.close();
    const notice = data?.toast as { message: string; tone: "success" | "warning" } | undefined;
    if (notice) toast(notice.message, notice.tone);
    else if (form.dataset.success) toast(form.dataset.success, "success");
    if (form.dataset.refresh !== "none") await refreshRegions(form.dataset.refresh?.split(" "));
    setBusy(submit, false);
    // Un diálogo que no se cambió (fuera de las regiones), o un formulario con data-reset, queda vacío para la próxima vez.
    if (form.isConnected && (form.closest("dialog") || "reset" in form.dataset)) form.reset();
    return;
  }

  setBusy(submit, false);
  if (isInputError(error)) {
    let first: HTMLElement | null = null;
    for (const [field, messages] of Object.entries(error.fields)) {
      const input = form.querySelector<HTMLElement>(`[name="${field}"]`);
      const message = document.getElementById(`${form.id ? `${form.id}-` : ""}${field}-error`);
      input?.setAttribute("aria-invalid", "true");
      if (message) message.textContent = (messages as string[])[0] ?? "";
      else if (notice) notice.textContent = (messages as string[])[0] ?? "";
      first ??= input;
    }
    first?.focus();
    return;
  }
  if (notice) {
    notice.textContent = error.message || "No se pudo guardar. Intenta de nuevo.";
    // El aviso está al final del formulario: que se vea aunque el diálogo tenga scroll.
    notice.scrollIntoView({ block: "nearest" });
  } else {
    // Un toast quedaría detrás del diálogo modal (inerte, sin poder leerse ni cerrarse): primero se cierra el diálogo.
    form.closest("dialog")?.close();
    toast(error.message || "No se pudo guardar. Intenta de nuevo.", "error");
  }
}, true);

// Cambios sin guardar: se compara lo que hay en el formulario con lo que tenía al cargar.
const unsaved = new Set<HTMLFormElement>();

/** Los valores del formulario como texto comparable; de un archivo, su nombre y tamaño. */
const snapshot = (form: HTMLFormElement) =>
  JSON.stringify([...new FormData(form)].map(([key, value]) => [key, value instanceof File ? `${value.name}:${value.size}` : value]));

// También en las regiones que llegan nuevas tras guardar.
// El borrador va antes que trackChanges: lo restaurado cuenta como cambio sin guardar.
const drafting = new WeakSet<HTMLFormElement>();
onRegions((root) => {
  // data-draft="manual": el formulario arma su propio borrador (p. ej. con filas que se agregan); aquí solo se borra al guardar.
  for (const form of root.querySelectorAll<HTMLFormElement>('form[data-draft]:not([data-draft="manual"])')) {
    if (drafting.has(form)) continue;
    drafting.add(form);
    keepDraft(form, formDraftKey(form));
  }
  for (const form of root.querySelectorAll<HTMLFormElement>("form[data-track-changes]")) trackChanges(form);
});

const tracked = new WeakSet<HTMLFormElement>();
function trackChanges(form: HTMLFormElement) {
  if (tracked.has(form)) return;
  tracked.add(form);
  const initial = snapshot(form);
  const submit = form.querySelector<HTMLButtonElement>("button[type=submit]");
  const status = form.querySelector<HTMLElement>("[data-change-status]");
  const update = () => {
    const dirty = snapshot(form) !== initial;
    if (dirty) unsaved.add(form);
    else unsaved.delete(form);
    form.toggleAttribute("data-dirty", dirty);
    if (submit) submit.disabled = !dirty;
    if (status) status.textContent = dirty ? "Tienes cambios sin guardar" : "Sin cambios";
    form.dispatchEvent(new CustomEvent("formchange", { detail: { dirty } }));
  };
  form.addEventListener("input", update);
  form.addEventListener("change", update);
  // Al cerrar un diálogo sin guardar, sus cambios no cuentan para el aviso al salir.
  form.closest("dialog")?.addEventListener("close", () => unsaved.delete(form));
  update();
}

const hasUnsaved = () => [...unsaved].some((form) => form.isConnected && !form.closest("dialog:not([open])"));

// Recargar o cerrar la pestaña: solo el aviso nativo puede frenarlos.
window.addEventListener("beforeunload", (event) => {
  if (hasUnsaved()) event.preventDefault();
});
// «Atrás» o «Adelante» con cambios sin guardar: se deja al navegador cargar la página entera, así sale el aviso nativo.
document.addEventListener("astro:before-preparation", (event) => {
  if (event.navigationType === "traverse" && hasUnsaved()) event.preventDefault();
});

// Un enlace de la app con cambios sin guardar: se pregunta con nuestro diálogo antes de navegar (el ClientRouter no actúa
// si el clic ya se canceló; por eso va en captura). Al confirmar, se sale sin el aviso nativo.
document.addEventListener(
  "click",
  async (event) => {
    if (event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey || !hasUnsaved()) return;
    const link = (event.target as Element).closest?.("a[href]");
    if (!(link instanceof HTMLAnchorElement) || link.target || link.hasAttribute("download")) return;
    const url = new URL(link.href);
    if (url.origin !== location.origin || (url.pathname === location.pathname && url.search === location.search)) return;
    event.preventDefault();
    const leave = await confirmDialog("Si sales ahora, se pierden los cambios que no guardaste.", {
      title: "¿Salir sin guardar?",
      confirmLabel: "Salir sin guardar",
      danger: true,
    });
    if (!leave) return;
    unsaved.clear();
    navigate(url.href);
  },
  { capture: true },
);

document.addEventListener("click", async (event) => {
  const target = event.target instanceof Element ? event.target : null;
  const opener = target?.closest<HTMLElement>("[data-open-dialog]");
  if (opener) {
    const dialog = document.getElementById(opener.dataset.openDialog!) as HTMLDialogElement | null;
    if (!dialog) return;
    dialog.showModal();
    opened.set(dialog, dialogSnapshot(dialog));
    dialog.querySelector<HTMLElement>("input:not([type=hidden]), select, textarea")?.focus();
    return;
  }
  const closer = target?.closest<HTMLElement>("[data-close-dialog]");
  if (closer) {
    const form = closer.closest("form");
    // Cancelar con un borrador escrito: se pregunta antes de perderlo. Esc, la X y el fondo lo conservan.
    if (form?.dataset.draft !== undefined && hasDraft(formDraftKey(form))) {
      if (!(await confirmDiscard())) return;
      clearDraft(formDraftKey(form));
      form.reset();
    }
    closer.closest("dialog")?.close();
    return;
  }
  // Clic en el fondo del diálogo: lo cierra solo si no hay nada escrito (un toque de más en el celular no borra lo cargado).
  if (target instanceof HTMLDialogElement && target.classList.contains("modal") && dialogSnapshot(target) === opened.get(target)) target.close();
});

// Lo que tenía cada diálogo al abrirse, para saber si el clic en el fondo perdería cambios.
const opened = new WeakMap<HTMLDialogElement, string>();
const dialogSnapshot = (dialog: HTMLDialogElement) => [...dialog.querySelectorAll("form")].map(snapshot).join("|");

// Al cerrar un diálogo, sus errores no quedan para la próxima vez que se abra.
document.addEventListener(
  "close",
  (event) => {
    const dialog = event.target;
    if (!(dialog instanceof HTMLDialogElement) || !dialog.classList.contains("modal")) return;
    for (const el of dialog.querySelectorAll<HTMLElement>(".field-error, [data-form-notice]")) el.textContent = "";
    for (const el of dialog.querySelectorAll("[aria-invalid]")) el.removeAttribute("aria-invalid");
  },
  true,
);
