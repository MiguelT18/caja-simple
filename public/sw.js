// Service worker de Caja Simple: avisos push (ver supabase/functions/send-push), página sin conexión
// y una copia de cada página de /app ya vista para abrirla sin red (la cola de ventas vive en src/scripts/sale-queue.ts).
const SHELL = "shell-v3"; // offline.html (con todo adentro: sin red no carga otro archivo) y los archivos con hash de /_astro (no cambian nunca)
// shortcut: los /_astro de builds viejos se acumulan hasta cambiar SHELL; poda por fecha si la caché crece.
const PAGES = "pages-v3"; // la última copia de cada página de /app ya vista: se borra al entrar o salir de una cuenta
const MAX_PAGES = 60; // shortcut: poda por orden de llegada, no por uso; cambia a LRU si la gente nota copias que faltan.
const SESSION_CHANGE = new Set(["/api/auth/login", "/api/auth/signup", "/api/auth/callback", "/api/auth/logout"]);

/** Guarda la copia de una página de /app (navegación completa, ClientRouter o refreshRegions) y poda las más viejas. */
async function keep(key, res) {
  const cache = await caches.open(PAGES);
  await cache.delete(key); // al volver a guardarla pasa al final: la poda borra las que hace más tiempo no se abren
  await cache.put(key, res);
  const keys = await cache.keys();
  await Promise.all(keys.slice(0, Math.max(0, keys.length - MAX_PAGES)).map((k) => cache.delete(k)));
}

self.addEventListener("install", (event) => {
  event.waitUntil(caches.open(SHELL).then((c) => c.addAll(["/offline.html"])));
  self.skipWaiting();
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches.keys().then((keys) => Promise.all(keys.filter((k) => k !== SHELL && k !== PAGES).map((k) => caches.delete(k)))).then(() => self.clients.claim()),
  );
});

self.addEventListener("fetch", (event) => {
  const { request } = event;
  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;
  // En un equipo compartido, las copias no deben pasar de una cuenta a otra.
  if (SESSION_CHANGE.has(url.pathname)) {
    event.waitUntil(caches.delete(PAGES));
    return;
  }
  if (request.method !== "GET") return;

  if (url.pathname.startsWith("/_astro/")) {
    event.respondWith(
      caches.match(request).then(
        (hit) =>
          hit ??
          fetch(request).then((res) => {
            if (res.ok) caches.open(SHELL).then((c) => c.put(request, res.clone()));
            return res;
          }),
      ),
    );
    return;
  }

  if (!url.pathname.startsWith("/app")) return;
  const navigation = request.mode === "navigate";
  // Siempre primero la red: caja, stock y avisos salen frescos. La copia es solo para cuando no hay conexión.
  const key = url.pathname + url.search;
  event.respondWith(
    fetch(request)
      .then((res) => {
        const html = (res.headers.get("content-type") ?? "").startsWith("text/html");
        if (res.ok && html && new URL(res.url).pathname.startsWith("/app")) event.waitUntil(keep(key, res.clone()));
        return res;
      })
      .catch(async () => {
        const copy = await caches.match(key, { cacheName: PAGES });
        if (copy) return copy;
        // Sin copia: la navegación completa muestra la página sin conexión; un fetch falla y el ClientRouter navega entero.
        return navigation ? (await caches.match("/offline.html")) ?? Response.error() : Response.error();
      }),
  );
});

self.addEventListener("push", (event) => {
  const { title = "Caja Simple", body = "", url = "/app" } = event.data?.json() ?? {};
  event.waitUntil(self.registration.showNotification(title, { body, icon: "/icons/icon-192.png", badge: "/favicon.svg", data: { url } }));
});

// Al tocar el aviso: enfoca una pestaña de la app si hay una abierta; si no, abre una.
self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  const url = new URL(event.notification.data?.url ?? "/app", self.location.origin).href;
  event.waitUntil(
    self.clients.matchAll({ type: "window", includeUncontrolled: true }).then((windows) => {
      const open = windows.find((w) => new URL(w.url).origin === self.location.origin);
      return open ? open.focus().then((w) => w?.navigate(url)) : self.clients.openWindow(url);
    }),
  );
});
