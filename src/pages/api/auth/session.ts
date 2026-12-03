import type { APIRoute } from "astro";

/**
 * ¿Ya hay sesión en este navegador? Lo pregunta la página de crear cuenta mientras espera que la persona confirme su
 * correo (el enlace abre otra pestaña, que deja la cookie): al haberla, entra sola (src/scripts/auth-form.ts).
 */
export const GET: APIRoute = ({ locals }) =>
  Response.json({ signedIn: !!locals.userId }, { headers: { "Cache-Control": "no-store" } });
