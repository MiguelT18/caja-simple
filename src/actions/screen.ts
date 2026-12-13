// La pantalla de una estación de cocina: no tiene sesión de persona. La identifica un token guardado en una cookie,
// y las funciones de la base (station_*) solo le dejan tocar lo de su estación y su sucursal.
import { ActionError, defineAction, type ActionAPIContext } from "astro:actions";
import { z } from "astro/zod";
import { rateLimit } from "@/lib/cache";
import { check, uuid } from "./shared";

export const SCREEN_COOKIE = "pantalla";

function screenToken(context: ActionAPIContext) {
  const token = context.cookies.get(SCREEN_COOKIE)?.value;
  if (!token) throw new ActionError({ code: "UNAUTHORIZED", message: "Esta pantalla no está vinculada." });
  return token;
}

export const screen = {
  /** Vincula este equipo con el código de 10 letras y números que da «Mesas y cocina» (vale 10 minutos, una vez). */
  pairScreen: defineAction({
    accept: "form",
    input: z.object({ code: z.string().trim().min(1, "Escribe el código").max(20) }),
    handler: async ({ code }, context) => {
      if (!(await rateLimit(`pair:${context.clientAddress}`, 10, 10 * 60)))
        throw new ActionError({ code: "TOO_MANY_REQUESTS", message: "Demasiados intentos. Espera unos minutos." });
      const token = [...crypto.getRandomValues(new Uint8Array(32))].map((b) => b.toString(16).padStart(2, "0")).join("");
      const { data, error } = await context.locals.supabase.rpc("pair_station", { p_code: code.replace(/[\s-]/g, ""), p_token: token });
      check(error);
      if (!data) throw new ActionError({ code: "BAD_REQUEST", message: "Ese código no sirve o ya venció. Pide uno nuevo en «Mesas y cocina»." });
      context.cookies.set(SCREEN_COOKIE, token, { path: "/", httpOnly: true, secure: import.meta.env.PROD, sameSite: "lax", maxAge: 60 * 60 * 24 * 400 });
      return { ok: true };
    },
  }),

  /** Un toque en la cocina: el plato pasa a listo (o vuelve a pendiente si fue un error). */
  screenTask: defineAction({
    accept: "form",
    input: z.object({ task: uuid, status: z.enum(["pendiente", "preparando", "listo"]) }),
    handler: async ({ task, status }, context) => {
      const { error } = await context.locals.supabase.rpc("station_set_status", { p_token: screenToken(context), p_task: task, p_status: status });
      check(error);
      return { ok: true };
    },
  }),
};
