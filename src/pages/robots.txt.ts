// robots.txt: deja indexar las páginas públicas y deja fuera la app, los endpoints, la pantalla de cocina y los enlaces
// de afiliados. /auth no se bloquea: sus páginas llevan `noindex` (BaseHead) y el buscador tiene que poder leerlo.
import type { APIRoute } from "astro";

export const prerender = true;

export const GET: APIRoute = ({ site }) =>
  new Response(
    [
      "User-agent: *",
      "Allow: /",
      "Disallow: /app",
      "Disallow: /api/",
      "Disallow: /pantalla",
      "Disallow: /r/",
      "",
      `Sitemap: ${new URL("/sitemap.xml", site).href}`,
      "",
    ].join("\n"),
    { headers: { "Content-Type": "text/plain; charset=utf-8" } },
  );
