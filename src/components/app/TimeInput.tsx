// Campo de hora de la casa para las islas React: el mismo de TimeInput.astro (texto con una lista cada 15 minutos,
// scripts/time-field.ts). Controlado con `value` y `onValueChange`, siempre en «HH:MM»; lo que se ve sigue el formato de
// la persona (<body data-time-format>, Tu cuenta › Formato de hora): «14:00» o «2:00 p. m.».
import { useEffect, useRef, useState } from "react";
import "@/scripts/time-field";
import { formatTime, parseTime, type TimeFormat } from "@/lib/dates";
import { cn } from "@/lib/utils";

type Props = Omit<React.InputHTMLAttributes<HTMLInputElement>, "type" | "value" | "onChange"> & {
  /** «HH:MM» o vacío. */
  value: string;
  /** Recibe «HH:MM» cuando lo escrito ya es una hora; si no, el texto tal cual (vacío al borrar). */
  onValueChange: (value: string) => void;
};

const formatIn = (el: Element | null): TimeFormat => (el?.closest<HTMLElement>("[data-time-format]")?.dataset.timeFormat === "12" ? "12" : "24");
const shown = (value: string, format: TimeFormat) => {
  const time = parseTime(value);
  return time ? formatTime(time, format) : value;
};

export function TimeInput({ className, value, onValueChange, ...props }: Props) {
  const ref = useRef<HTMLInputElement>(null);
  const [format, setFormat] = useState<TimeFormat>("24");
  const [text, setText] = useState(value);

  // El formato se lee del documento (en el servidor no hay): sale de <body data-time-format>.
  useEffect(() => setFormat(formatIn(ref.current)), []);
  // Un valor nuevo desde afuera se muestra en el formato; lo que se está escribiendo y ya vale lo mismo no se toca.
  useEffect(() => {
    if ((parseTime(text) ?? text) !== value) setText(shown(value, format));
    else if (document.activeElement !== ref.current) setText(shown(text, format));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [value, format]);

  return (
    <input
      ref={ref}
      type="text"
      inputMode="numeric"
      autoComplete="off"
      maxLength={11}
      placeholder={format === "12" ? "h:mm a. m." : "HH:MM"}
      role="combobox"
      aria-autocomplete="list"
      aria-haspopup="listbox"
      aria-expanded={false}
      data-time-field=""
      className={cn("input num", className)}
      value={text}
      onChange={(e) => {
        setText(e.target.value);
        onValueChange(parseTime(e.target.value) ?? e.target.value);
      }}
      {...props}
    />
  );
}
