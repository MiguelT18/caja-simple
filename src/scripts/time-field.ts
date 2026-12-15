// Campo de hora de la casa (TimeInput.astro y TimeInput.tsx): un <input> de texto «HH:MM» que se puede escribir («830»
// queda 08:30) y, pegada a él, una lista cada 15 minutos para elegir con el mouse o las flechas. Reemplaza al
// <input type="time"> del navegador. Todo va delegado en document: sirve en filas clonadas de un <template>, en las
// regiones que se cambian y en las islas React (el valor se escribe con el setter nativo y avisa con input/change, así
// el onChange de React lo ve).
// Formato: dentro de un contenedor con data-time-format="12" las horas se ven y se escriben en 12 horas («2:00 p. m.»);
// si no, en 24 («14:00»). Quien lee el valor lo pasa por parseTime, que entiende las dos.
import { formatTime, parseTime, type TimeFormat } from "@/lib/dates";

const FIELD = "input[data-time-field]";
const TIMES = Array.from({ length: 96 }, (_, i) => `${String(Math.floor(i / 4)).padStart(2, "0")}:${String((i % 4) * 15).padStart(2, "0")}`);

let current: { input: HTMLInputElement; panel: HTMLElement } | null = null;

const formatOf = (input: HTMLInputElement): TimeFormat =>
  input.closest<HTMLElement>("[data-time-format]")?.dataset.timeFormat === "12" ? "12" : "24";
let counter = 0;

/** La lista de un campo: dentro de su diálogo (fuera de él, un diálogo modal la dejaría inerte) o al final del body. */
function panelOf(input: HTMLInputElement) {
  if (!input.dataset.timeList || !document.getElementById(input.dataset.timeList)) {
    const id = `time-list-${++counter}`;
    const panel = document.createElement("ul");
    panel.id = id;
    panel.className = "time-panel";
    panel.setAttribute("role", "listbox");
    panel.setAttribute("aria-label", "Horas");
    panel.popover = "manual";
    panel.append(
      ...TIMES.map((t) => {
        const li = document.createElement("li");
        li.className = "time-option num";
        li.id = `${id}-${t.replace(":", "")}`;
        li.setAttribute("role", "option");
        li.setAttribute("aria-selected", "false");
        li.dataset.time = li.textContent = t;
        return li;
      }),
    );
    (input.closest('dialog, [role="dialog"]') ?? document.body).append(panel);
    input.dataset.timeList = id;
    input.setAttribute("aria-controls", id);
  }
  return document.getElementById(input.dataset.timeList)!;
}

const options = (panel: HTMLElement) => [...panel.querySelectorAll<HTMLElement>('[role="option"]')];

function highlight(input: HTMLInputElement, panel: HTMLElement, option: HTMLElement | undefined) {
  panel.querySelector('[aria-selected="true"]')?.setAttribute("aria-selected", "false");
  if (!option) return input.removeAttribute("aria-activedescendant");
  option.setAttribute("aria-selected", "true");
  input.setAttribute("aria-activedescendant", option.id);
  option.scrollIntoView({ block: "nearest" });
}

/** Lo escrito: la hora exacta, la siguiente de la lista o la primera que empieza igual («1» → 10:00 o 1:00 a. m.). */
function nearest(panel: HTMLElement, text: string) {
  const all = options(panel);
  const time = parseTime(text);
  if (time) return all.find((o) => o.dataset.time! >= time) ?? all.at(-1);
  const typed = text.trim().toLowerCase();
  if (!typed) return undefined;
  return all.find((o) => o.dataset.time!.startsWith(typed.padStart(2, "0"))) ?? all.find((o) => o.textContent!.startsWith(typed));
}

function place(input: HTMLInputElement, panel: HTMLElement) {
  const rect = input.getBoundingClientRect();
  if (rect.bottom < 0 || rect.top > innerHeight) return close();
  const width = Math.max(rect.width, 112);
  panel.style.left = `${Math.max(8, Math.min(rect.left, innerWidth - width - 8))}px`;
  panel.style.width = `${width}px`;
  const height = panel.offsetHeight;
  const below = rect.bottom + 4 + height <= innerHeight || rect.top - 4 - height < 0;
  panel.style.top = `${below ? rect.bottom + 4 : rect.top - 4 - height}px`;
}

function open(input: HTMLInputElement) {
  if (input.readOnly || input.disabled) return;
  if (current?.input === input) return;
  close();
  const panel = panelOf(input);
  // La lista dice las horas en el formato del campo (puede haber cambiado desde la última vez).
  const format = formatOf(input);
  if (panel.dataset.format !== format) {
    for (const o of options(panel)) o.textContent = formatTime(o.dataset.time!, format);
    panel.dataset.format = format;
  }
  panel.showPopover();
  place(input, panel);
  input.setAttribute("aria-expanded", "true");
  current = { input, panel };
  highlight(input, panel, nearest(panel, input.value) ?? options(panel).find((o) => o.dataset.time === "08:00"));
}

function close() {
  if (!current) return;
  const { input, panel } = current;
  if (panel.matches(":popover-open")) panel.hidePopover();
  input.setAttribute("aria-expanded", "false");
  input.removeAttribute("aria-activedescendant");
  current = null;
}

/** Escribe la hora como lo haría la persona: React, los borradores y los formularios se enteran. */
function write(input: HTMLInputElement, time: string) {
  if (input.value === time) return;
  Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")!.set!.call(input, time);
  input.dispatchEvent(new Event("input", { bubbles: true }));
  input.dispatchEvent(new Event("change", { bubbles: true }));
}

// Al salir del campo, lo escrito queda como HH:MM («830» → 08:30); si no es una hora, se marca y no se cambia.
function normalize(input: HTMLInputElement) {
  const text = input.value.trim();
  const time = parseTime(text);
  if (time) {
    input.removeAttribute("aria-invalid");
    write(input, formatTime(time, formatOf(input)));
  } else if (text) input.setAttribute("aria-invalid", "true");
  else input.removeAttribute("aria-invalid");
}

// TimeInput.tsx también se carga al renderizar en el servidor: ahí no hay document.
if (typeof document !== "undefined") {
  document.addEventListener("focusin", (event) => {
    const target = event.target as Element;
    if (target.matches?.(FIELD)) open(target as HTMLInputElement);
  });

  document.addEventListener("focusout", (event) => {
    const target = event.target as Element;
    if (!target.matches?.(FIELD)) return;
    normalize(target as HTMLInputElement);
    if (current?.input === target) close();
  });

  document.addEventListener("click", (event) => {
    const target = event.target as Element;
    if (target.matches?.(FIELD)) return open(target as HTMLInputElement);
    const option = target.closest?.<HTMLElement>(".time-panel [role='option']");
    if (option && current) {
      const { input } = current;
      write(input, formatTime(option.dataset.time!, formatOf(input)));
      input.removeAttribute("aria-invalid");
      close();
    }
  });

  // El clic en una hora no le quita el foco al campo (si no, el blur cerraría la lista antes del clic).
  document.addEventListener("mousedown", (event) => {
    if ((event.target as Element).closest?.(".time-panel")) event.preventDefault();
  });

  document.addEventListener("input", (event) => {
    const target = event.target as Element;
    if (!target.matches?.(FIELD) || current?.input !== target) return;
    highlight(current.input, current.panel, nearest(current.panel, current.input.value));
  });

  document.addEventListener("keydown", (event) => {
    const target = event.target as Element;
    if (!target.matches?.(FIELD)) return;
    const input = target as HTMLInputElement;
    if (!current || current.input !== input) {
      if (event.key === "ArrowDown" || event.key === "ArrowUp") {
        event.preventDefault();
        open(input);
      }
      return;
    }
    const { panel } = current;
    const all = options(panel);
    const at = all.findIndex((o) => o.getAttribute("aria-selected") === "true");
    const go = (i: number) => (event.preventDefault(), highlight(input, panel, all[Math.max(0, Math.min(i, all.length - 1))]));
    if (event.key === "ArrowDown") go(at + 1);
    else if (event.key === "ArrowUp") go(at < 0 ? 0 : at - 1);
    else if (event.key === "PageDown") go(at + 4);
    else if (event.key === "PageUp") go(at - 4);
    else if (event.key === "Enter" && at >= 0) {
      // Enter elige la hora resaltada; sin lista abierta, envía el formulario como siempre.
      event.preventDefault();
      write(input, formatTime(all[at].dataset.time!, formatOf(input)));
      input.removeAttribute("aria-invalid");
      close();
    } else if (event.key === "Escape") {
      // Cierra solo la lista, no el diálogo.
      event.preventDefault();
      event.stopPropagation();
      close();
    }
  });

  // Se desplaza la página o el diálogo: la lista sigue al campo.
  let frame = 0;
  const follow = (event: Event) => {
    if (!current || current.panel.contains(event.target as Node)) return;
    cancelAnimationFrame(frame);
    frame = requestAnimationFrame(() => current && place(current.input, current.panel));
  };
  document.addEventListener("scroll", follow, { capture: true, passive: true });
  addEventListener("resize", follow);
  document.addEventListener("close", close, true);
}
