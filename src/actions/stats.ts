// Ideas para vender más con IA (Resumen del negocio). La Edge Function `ideas` lee los datos con la sesión de la
// dueña, comprueba plan y límite en la base (ai_ideas_quota) y guarda; aquí solo se arma el período y se traduce el error.
import { ActionError, defineAction } from "astro:actions";
import { z } from "astro/zod";
import { FunctionsHttpError } from "@supabase/supabase-js";
import { statsPeriods, statsRange } from "@/data/stats";
import { today } from "@/lib/dates";
import { db, limitsOf, uuid } from "./shared";

export const stats = {
  generateIdeas: defineAction({
    accept: "form",
    input: z.object({ businessId: uuid, period: z.string().max(10).optional() }),
    handler: async ({ businessId, period }, context) => {
      const sb = db(context);
      const { historyDays } = await limitsOf(sb, businessId);
      const range = statsRange(period ?? null, today(), historyDays);
      const name = statsPeriods(historyDays).find((p) => p.value === range.period)!.label;
      const { error } = await sb.functions.invoke("ideas", {
        body: {
          businessId,
          period: range.period,
          label: range.period === "todo" ? "desde el inicio" : range.period === "anio" ? "este año" : `últimos ${name}`,
          days: range.days,
          from: range.from,
          to: range.to,
          prevFrom: range.prev?.from,
          prevTo: range.prev?.to,
        },
      });
      if (!error) return;
      // La función responde { error } con un mensaje ya en español (el de la base o uno propio).
      const message = error instanceof FunctionsHttpError ? ((await error.context.json().catch(() => null)) as { error?: string } | null)?.error : undefined;
      const status = error instanceof FunctionsHttpError ? (error.context as Response).status : 0;
      if (status === 429) throw new ActionError({ code: "TOO_MANY_REQUESTS", message: message ?? "Ya pediste 3 ideas hoy." });
      if (status === 403) throw new ActionError({ code: "FORBIDDEN", message: message ?? "Las ideas con IA son del plan Negocio." });
      console.error(JSON.stringify({ level: "error", source: "action.generateIdeas", status, message: message ?? String(error) }));
      // Sin { error } en la respuesta, la función no llegó a correr (caída o sin desplegar; en local, sin `pnpm fn:ideas`).
      const fallback = import.meta.env.DEV
        ? "La función de ideas no responde: levanta `pnpm fn:ideas` en otra terminal (ver AGENTS.md › Comandos)."
        : "La IA no está disponible en este momento. Prueba de nuevo en unos minutos.";
      throw new ActionError({ code: "INTERNAL_SERVER_ERROR", message: message ?? fallback });
    },
  }),
};
