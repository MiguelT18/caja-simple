import { formatBs } from "@/lib/format";
import { mountDemo } from "./demo-play";

const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
const easeOutExpo = (t: number) => (t === 1 ? 1 : 1 - 2 ** (-10 * t));

// Los turnos se encienden al entrar en vista y se apagan al salir, así vuelven a encenderse
// cada vez que se pasa por ahí; sin JS quedan encendidos. `is-seen` no se quita: el contenido
// de cada pieza aparece una vez y no se vuelve a ocultar.
// La banda de encendido va del 25% al 65% de la pantalla: un turno se enciende al cruzar su borde inferior.
const LIT_TOP = 0.25;
const LIT_LINE = 0.65;
const shifts = [...document.querySelectorAll<HTMLElement>(".day .shift")];
if ("IntersectionObserver" in window) {
  // La tarjeta de cada turno se opera sola la primera vez que se enciende, y se pausa si el turno se apaga a medias.
  // Con movimiento reducido no se arma: queda el estado final del HTML.
  const demos = new Map<Element, { wake(): void }>();
  if (!reduceMotion) {
    for (const shift of shifts) {
      const card = shift.querySelector<HTMLElement>("[data-demo]");
      if (card) demos.set(shift, mountDemo(card, () => shift.classList.contains("is-lit")));
    }
  }
  const observer = new IntersectionObserver(
    (entries) => {
      for (const entry of entries) {
        entry.target.classList.toggle("is-lit", entry.isIntersecting);
        if (entry.isIntersecting) {
          entry.target.classList.add("is-seen");
          demos.get(entry.target)?.wake();
        }
      }
    },
    { rootMargin: `-${LIT_TOP * 100}% 0px -${(1 - LIT_LINE) * 100}% 0px` },
  );
  for (const shift of shifts) {
    shift.classList.add("is-armed");
    observer.observe(shift);
  }

  // El aviso push de ejemplo llega una vez, cuando su sección entra en vista; sin JS ya está ahí.
  const push = document.querySelector<HTMLElement>("[data-push]");
  if (push) {
    push.classList.add("is-armed");
    const pushObserver = new IntersectionObserver(
      ([entry]) => {
        if (!entry.isIntersecting) return;
        push.classList.add("is-seen");
        pushObserver.disconnect();
      },
      { rootMargin: "0px 0px -30% 0px" },
    );
    pushObserver.observe(push);
  }
}

// Volver arriba: se muestra cuando el primer bloque de la página (el hero en /) ya salió de la pantalla.
const toTop = document.querySelector<HTMLElement>("[data-to-top]");
const hero = document.querySelector("main > :first-child");
if (toTop && hero && "IntersectionObserver" in window) {
  toTop.dataset.hidden = "";
  new IntersectionObserver(([entry]) => toTop.toggleAttribute("data-hidden", entry.isIntersecting)).observe(hero);
  // Al llegar arriba, el foco pasa a la marca para que el teclado siga desde el inicio.
  toTop.addEventListener("click", (event) => {
    event.preventDefault();
    window.scrollTo({ top: 0, behavior: reduceMotion ? "auto" : "smooth" });
    document.querySelector<HTMLElement>(".site-header .brand")?.focus({ preventScroll: true });
  });
}

// Alto real del encabezado (con la promo de fundadores, que se corta en una o dos líneas): lo usan los anclajes
// (scroll-padding) para quedar justo debajo.
const header = document.querySelector<HTMLElement>(".site-header");
if (header && "ResizeObserver" in window) {
  new ResizeObserver(() => document.documentElement.style.setProperty("--header-h", `${header.offsetHeight}px`)).observe(header);
}

// Barra: se esconde al bajar y aparece al subir. Ignora movimientos pequeños para no parpadear.
let lastY = window.scrollY;
window.addEventListener(
  "scroll",
  () => {
    const y = window.scrollY;
    if (y < 80) {
      delete document.body.dataset.header;
    } else if (y > lastY + 6) {
      document.body.dataset.header = "hidden";
    } else if (y < lastY - 6) {
      delete document.body.dataset.header;
    } else {
      return;
    }
    lastY = y;
  },
  { passive: true },
);

if (!reduceMotion) {
  // Montos de la tarjeta del hero: cuentan desde 0 hasta el valor que ya trae el HTML.
  for (const el of document.querySelectorAll<HTMLElement>("[data-count]")) {
    const target = Number(el.dataset.count);
    const sign = el.dataset.sign as "+" | "−" | undefined;
    const start = performance.now() + Number(el.dataset.delay ?? 0);
    // El lector de pantalla lee solo el valor final; la cuenta animada es visual (si no, lee números a medio contar).
    const shown = Object.assign(document.createElement("span"), { textContent: el.textContent });
    shown.setAttribute("aria-hidden", "true");
    el.replaceChildren(shown, Object.assign(document.createElement("span"), { className: "sr-only", textContent: el.textContent }));
    const tick = (now: number) => {
      const t = Math.min(1, Math.max(0, (now - start) / 900));
      shown.textContent = formatBs(target * easeOutExpo(t), sign);
      if (t < 1) requestAnimationFrame(tick);
    };
    requestAnimationFrame(tick);
  }
}
