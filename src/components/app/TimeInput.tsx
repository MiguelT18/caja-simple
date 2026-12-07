// Campo de hora de la casa para las islas React: el mismo de TimeInput.astro (texto «HH:MM» con una lista cada 15
// minutos, scripts/time-field.ts). Controlado como cualquier input: `value` + `onChange`.
import "@/scripts/time-field";
import { cn } from "@/lib/utils";

export function TimeInput({ className, ...props }: Omit<React.InputHTMLAttributes<HTMLInputElement>, "type">) {
  return (
    <input
      type="text"
      inputMode="numeric"
      autoComplete="off"
      maxLength={5}
      placeholder="HH:MM"
      role="combobox"
      aria-autocomplete="list"
      aria-haspopup="listbox"
      aria-expanded={false}
      data-time-field=""
      className={cn("input num", className)}
      {...props}
    />
  );
}
