import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { CalendarDays } from "lucide-react";
import { es } from "react-day-picker/locale";
import { Button } from "@/components/ui/button";
import { Calendar } from "@/components/ui/calendar";

// El día viaja como AAAA-MM-DD (igual que la base); el calendario trabaja con Date a medianoche local.
const toDate = (day: string) => {
  const [y, m, d] = day.split("-").map(Number);
  return new Date(y, m - 1, d);
};
const pad = (n: number) => String(n).padStart(2, "0");
const toDay = (date: Date) => `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
const dayFormat = new Intl.DateTimeFormat("es-BO", { weekday: "short", day: "numeric", month: "short", year: "numeric" });
const show = (day: string) => dayFormat.format(toDate(day)).replaceAll(".", "");

interface Props {
  /** Del botón: el <label for> de afuera lo nombra. */
  id: string;
  /** Con nombre, manda el día en un campo oculto (formularios de Astro o de React). */
  name?: string;
  /** Controlado desde fuera, con onValueChange. */
  value?: string;
  defaultValue?: string;
  onValueChange?: (day: string) => void;
  min?: string;
  max?: string;
  placeholder?: string;
  /** Campo opcional: ofrece «Quitar fecha». */
  clearable?: boolean;
  "aria-invalid"?: boolean;
  "aria-describedby"?: string;
}

/**
 * Un día, con el calendario de la casa (el mismo de DateRangePicker), en lugar del <input type="date"> del navegador.
 * Con `name` escribe un campo oculto: sirve en cualquier <form>; un reset del formulario vuelve a `defaultValue`.
 * El calendario es un popover nativo pegado al botón (no un portal): así funciona también dentro de un <dialog> modal,
 * que deja inerte todo lo de afuera.
 */
export default function DatePicker({
  id,
  name,
  value: controlled,
  defaultValue = "",
  onValueChange,
  min,
  max,
  placeholder = "Elegir día",
  clearable = false,
  "aria-invalid": invalid,
  "aria-describedby": describedBy,
}: Props) {
  const [own, setOwn] = useState(defaultValue);
  const value = controlled ?? own;
  const [open, setOpen] = useState(false);
  const [month, setMonth] = useState(() => toDate(value || min || toDay(new Date())));
  const hidden = useRef<HTMLInputElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  const panel = useRef<HTMLDivElement>(null);

  // Un borrador restaurado cambia el campo oculto desde fuera; un reset del formulario vuelve al día de partida.
  useEffect(() => {
    const input = hidden.current;
    if (!input || controlled !== undefined) return;
    const pull = () => setOwn(input.value);
    const reset = () => setTimeout(() => setOwn(defaultValue));
    input.addEventListener("change", pull);
    input.form?.addEventListener("reset", reset);
    return () => {
      input.removeEventListener("change", pull);
      input.form?.removeEventListener("reset", reset);
    };
  }, [controlled, defaultValue]);

  function close(focusTrigger = false) {
    setOpen(false);
    if (focusTrigger) trigger.current?.focus();
  }

  function set(day: string) {
    if (controlled === undefined) setOwn(day);
    onValueChange?.(day);
    close(true);
    // Tras el render, el campo oculto ya tiene el día: el aviso de cambio para el formulario (borrador, «Sin guardar»).
    requestAnimationFrame(() => hidden.current?.dispatchEvent(new Event("change", { bubbles: true })));
  }

  // Debajo del botón; si no cabe, arriba. Se recalcula al desplazar; un clic afuera lo cierra.
  useLayoutEffect(() => {
    const p = panel.current;
    const t = trigger.current;
    if (!p || !t) return;
    if (!open) {
      if (p.matches(":popover-open")) p.hidePopover();
      return;
    }
    p.showPopover();
    const place = () => {
      const rect = t.getBoundingClientRect();
      if (rect.bottom < 0 || rect.top > innerHeight) return close();
      p.style.left = `${Math.max(8, Math.min(rect.left, innerWidth - p.offsetWidth - 8))}px`;
      const height = p.offsetHeight;
      const below = rect.bottom + 4 + height <= innerHeight || rect.top - 4 - height < 0;
      p.style.top = `${below ? rect.bottom + 4 : Math.max(8, rect.top - 4 - height)}px`;
    };
    place();
    let frame = 0;
    const follow = (event: Event) => {
      if (p.contains(event.target as Node)) return;
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(place);
    };
    const outside = (event: PointerEvent) => {
      const target = event.target as Node;
      if (!p.contains(target) && !t.contains(target)) close();
    };
    document.addEventListener("scroll", follow, { capture: true, passive: true });
    addEventListener("resize", follow);
    document.addEventListener("pointerdown", outside, true);
    return () => {
      cancelAnimationFrame(frame);
      document.removeEventListener("scroll", follow, { capture: true });
      removeEventListener("resize", follow);
      document.removeEventListener("pointerdown", outside, true);
    };
  }, [open]);

  return (
    <>
      <button
        ref={trigger}
        type="button"
        id={id}
        className="input flex w-full items-center gap-2 text-left"
        aria-haspopup="dialog"
        aria-expanded={open}
        aria-controls={`${id}-calendar`}
        aria-invalid={invalid}
        aria-describedby={describedBy}
        onClick={() => {
          if (!open) setMonth(toDate(value || min || toDay(new Date())));
          setOpen(!open);
        }}
      >
        <CalendarDays size={18} strokeWidth={1.75} aria-hidden="true" className="shrink-0 text-muted-foreground" />
        <span className={value ? "min-w-0 flex-1 truncate tabular-nums" : "min-w-0 flex-1 truncate text-muted-foreground"}>{value ? show(value) : placeholder}</span>
      </button>
      <div
        ref={panel}
        id={`${id}-calendar`}
        popover="manual"
        role="dialog"
        aria-label="Elegir día"
        className="fixed inset-auto m-0 max-w-[calc(100vw-1rem)] rounded-[0.75rem] border border-[var(--color-border)] bg-[var(--color-surface)] p-0 text-[var(--color-text)] shadow-[var(--shadow-md)]"
        onKeyDown={(event) => {
          // Cierra solo el calendario, no el diálogo.
          if (event.key !== "Escape") return;
          event.preventDefault();
          event.stopPropagation();
          close(true);
        }}
      >
        {open && (
          <Calendar
            mode="single"
            locale={es}
            autoFocus
            selected={value ? toDate(value) : undefined}
            onDayClick={(date, modifiers) => !modifiers.disabled && set(toDay(date))}
            month={month}
            onMonthChange={setMonth}
            disabled={[...(max ? [{ after: toDate(max) }] : []), ...(min ? [{ before: toDate(min) }] : [])]}
            className="mx-auto p-2 [--cell-size:--spacing(8)] pointer-coarse:[--cell-size:--spacing(10)]"
          />
        )}
        {clearable && value && (
          <div className="flex justify-end border-t p-2">
            <Button type="button" size="sm" variant="ghost" onClick={() => set("")}>
              Quitar fecha
            </Button>
          </div>
        )}
      </div>
      {name && <input ref={hidden} type="hidden" name={name} value={value} data-draft-value="" />}
    </>
  );
}
