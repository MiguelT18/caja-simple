// sitemap.xml: las páginas públicas que se indexan. Una página pública nueva se agrega aquí y en el pie (AGENTS.md ›
// SEO y Web Vitals). La app es SSR, así que un endpoint simple alcanza (sin @astrojs/sitemap).
import type { APIRoute } from "astro";

export const prerender = true;

const pages = ["/", "/planes", "/privacidad", "/terminos"];

export const GET: APIRoute = ({ site }) =>
  new Response(
    `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${pages
      .map((path) => `  <url><loc>${new URL(path, site).href}</loc></url>`)
      .join("\n")}\n</urlset>\n`,
    { headers: { "Content-Type": "application/xml; charset=utf-8" } },
  );
