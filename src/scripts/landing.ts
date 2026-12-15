import { formatBs } from "@/lib/format";
import { mountDemo } from "./demo-play";

const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
const easeOutExpo = (t: number) => (t === 1 ? 1 : 1 - 2 ** (-10 * t));

// «Un día en el local» sigue al scroll en los dos sentidos. La línea de lectura está al 60% de la pantalla:
// - cada turno se enciende cuando la línea pasa su punto y se apaga cuando vuelve a quedar arriba;
// - el relleno de la línea del día (--fill, 0–1) baja con el scroll hasta el turno siguiente y se recoge al subir;
// - la tarjeta de cada turno avanza mientras está encendido y se rebobina al apagarse (demo-play.ts);
// - el turno actual (el último encendido) lleva `is-current`: su tarjeta brilla como neón en el color del turno.
// Sin JS o con movimiento reducido todo queda encendido, con el estado final del HTML.
const READ_LINE = 0.6;
const shifts = [...document.querySelectorAll<HTMLElement>("section.day .shift")];
const day = document.querySelector<HTMLElement>("section.day");
if (day && shifts.length && !reduceMotion && "IntersectionObserver" in window) {
  const dots = shifts.map((shift) => shift.querySelector<HTMLElement>(".shift-dot")!);
  const demos = shifts.map((shift) => {
    const card = shift.querySelector<HTMLElement>("[data-demo]");
    return card ? mountDemo(card, () => shift.classList.contains("is-lit")) : null;
  });
  let queued = false;

  const update = () => {
    queued = false;
    const line = window.innerHeight * READ_LINE;
    // Primero se lee todo el layout y después se escribe, para no forzar cálculos en cada turno.
    const centers = dots.map((dot) => {
      const r = dot.getBoundingClientRect();
      return r.top + r.height / 2;
    });
    const current = centers.findLastIndex((center) => center <= line);
    shifts.forEach((shift, i) => {
      const lit = centers[i] <= line;
      shift.classList.toggle("is-current", i === current);
      const next = centers[i + 1];
      const fill = next === undefined ? 0 : Math.min(1, Math.max(0, (line - centers[i]) / (next - centers[i])));
      shift.style.setProperty("--fill", fill.toFixed(4));
      if (lit !== shift.classList.contains("is-lit")) {
        shift.classList.toggle("is-lit", lit);
        demos[i]?.wake();
      }
    });
  };
  const schedule = () => {
    if (queued) return;
    queued = true;
    requestAnimationFrame(update);
  };

  for (const shift of shifts) shift.classList.add("is-armed");
  update();

  // Solo escucha el scroll mientras la sección está cerca de la pantalla.
  let listening = false;
  new IntersectionObserver(
    ([entry]) => {
      if (entry.isIntersecting === listening) return;
      listening = entry.isIntersecting;
      if (listening) {
        window.addEventListener("scroll", schedule, { passive: true });
        window.addEventListener("resize", schedule, { passive: true });
        schedule();
      } else {
        window.removeEventListener("scroll", schedule);
        window.removeEventListener("resize", schedule);
        schedule(); // deja el estado justo al salir (todo encendido abajo, todo apagado arriba)
      }
    },
    { rootMargin: "50% 0px" },
  ).observe(day);
}

if ("IntersectionObserver" in window) {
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
