// Cuentas sobre las ventas reales del negocio para el Resumen (tendencia, hora pico, días). Puras, para probarlas.
import type { BusinessStats } from "./stats";

export const WEEKDAYS = ["lunes", "martes", "miércoles", "jueves", "viernes", "sábados", "domingos"];
/** «los viernes», por dow (1 = lunes). */
export const weekdayName = (dow: number) => WEEKDAYS[dow - 1] ?? "";
export const hourSpan = (h: number) => `${String(h).padStart(2, "0")}:00 a ${String((h + 1) % 24).padStart(2, "0")}:00`;

export const daysSince = (date: string, today: string) => Math.round((Date.parse(today) - Date.parse(date)) / 86_400_000);

/** Promedio por día con ventas de cada día de la semana: el mejor y el peor (solo si hay al menos 2). */
export function weekdayRange(weekdays: BusinessStats["weekdays"]) {
  const avg = weekdays.filter((w) => w.days > 0).map((w) => ({ dow: w.dow, avg: w.revenue / w.days }));
  if (avg.length < 2) return null;
  const sorted = [...avg].sort((a, b) => b.avg - a.avg);
  return { best: sorted[0], worst: sorted[sorted.length - 1] };
}

export function peakHour(hours: BusinessStats["hours"]) {
  const total = hours.reduce((n, h) => n + h.revenue, 0);
  if (total <= 0) return null;
  const top = hours.reduce((a, b) => (b.revenue > a.revenue ? b : a));
  return { hour: top.hour, share: top.revenue / total };
}

/** Variación en % frente al período anterior; null si no hay con qué comparar. */
export const trend = (current: number, previous: number | null) => (previous && previous > 0 ? Math.round(((current - previous) / previous) * 100) : null);
