// Autocompletado de personas al invitar: sugiere cuentas por nombre o correo (actions.searchPeople) en el popover de
// PeopleSuggest.astro, que comparten todos los campos de la página. La lista hace scroll y pide las siguientes 5 al
// acercarse al final. Elegir a alguien deja su nombre en el campo y su cuenta en `personId`; si no se elige a nadie,
// lo escrito tiene que ser un correo y se invita por él.
import { actions } from "astro:actions";
import { avatarColor } from "@/lib/format";

// byEmail: se encontró por su correo y se ve completo; si no, por su nombre, con el correo enmascarado.
type Person = { id: string; email: string; byEmail: boolean; name: string; avatarUrl?: string };
type Page = { people: Person[]; total: number; page: number };

// Búsquedas ya hechas (por negocio y página): volver a escribir lo mismo no espera a la red.
const cache = new Map<string, Page>();
/** El campo que tiene la lista abierta: el scroll de la lista es del popover, no de cada campo. */
let current: { more: () => void } | null = null;

/**
 * Conecta `input` con las sugerencias. Sin `businessId` (crear el primer negocio) busca sin negocio: la base lo deja
 * solo a quien todavía no es dueña de ninguno.
 */
export function peopleSearch(input: HTMLInputElement, personId: HTMLInputElement, businessId?: string) {
  const popover = document.getElementById("people-suggest");
  if (!popover) return;
  const list = popover.querySelector<HTMLElement>(".suggest-list")!;
  const skeleton = popover.querySelector<HTMLElement>(".suggest-skeleton")!;
  const empty = popover.querySelector<HTMLElement>(".suggest-empty")!;
  const status = popover.querySelector<HTMLElement>("[data-status]")!;

  if (!popover.dataset.ready) {
    popover.dataset.ready = "true";
    // Cerca del final (menos de una fila), pide las siguientes.
    list.addEventListener("scroll", () => list.scrollTop + list.clientHeight >= list.scrollHeight - 48 && current?.more(), { passive: true });
  }

  input.setAttribute("role", "combobox");
  input.setAttribute("aria-autocomplete", "list");
  input.setAttribute("aria-controls", "people-suggest-list");
  input.setAttribute("aria-expanded", "false");
  // Las teclas de la lista se anuncian aparte: en pantalla la pista queda corta.
  input.setAttribute("aria-describedby", `${input.getAttribute("aria-describedby") ?? ""} people-keys`.trim());

  let people: Person[] = [];
  let total = 0;
  let page = 0;
  let loadingMore = false;
  let query = "";
  let active = -1;
  let timer: ReturnType<typeof setTimeout>;
  let request = 0;

  const mine = () => current === controller;
  const hasMore = () => people.length < total;

  const open = () => {
    current = controller;
    const rect = input.getBoundingClientRect();
    popover.style.left = `${Math.max(8, Math.min(rect.left, innerWidth - Math.max(rect.width, 280) - 8))}px`;
    popover.style.width = `${Math.min(Math.max(rect.width, 280), innerWidth - 16)}px`;
    if (!popover.matches(":popover-open")) popover.showPopover();
    // Debajo del campo; si no cabe (el campo está cerca del borde de abajo), arriba.
    const height = popover.offsetHeight;
    const below = rect.bottom + 4 + height <= innerHeight || rect.top - 4 - height < 0;
    popover.style.top = `${below ? rect.bottom + 4 : rect.top - 4 - height}px`;
    input.setAttribute("aria-expanded", "true");
  };

  const close = () => {
    clearTimeout(timer);
    request++;
    loadingMore = false;
    if (mine()) {
      if (popover.matches(":popover-open")) popover.hidePopover();
      current = null;
    }
    input.setAttribute("aria-expanded", "false");
    input.removeAttribute("aria-activedescendant");
    active = -1;
  };

  const show = (state: "loading" | "results") => {
    const loading = state === "loading";
    popover.setAttribute("aria-busy", String(loading));
    skeleton.hidden = !loading;
    list.hidden = loading || !people.length;
    empty.hidden = loading || !!people.length;
  };

  const highlight = (index: number) => {
    active = index;
    list.querySelectorAll("[role=option]").forEach((el, i) => el.setAttribute("aria-selected", String(i === index)));
    if (index >= 0) {
      input.setAttribute("aria-activedescendant", `person-${index}`);
      document.getElementById(`person-${index}`)?.scrollIntoView({ block: "nearest" });
    } else input.removeAttribute("aria-activedescendant");
  };

  const choose = (index: number) => {
    const person = people[index];
    if (!person) return;
    // Solo el nombre a la vista; se invita por la cuenta, sin importar cómo se la encontró.
    input.value = person.name || person.email;
    personId.value = person.id;
    input.dispatchEvent(new Event("change", { bubbles: true }));
    close();
  };

  const option = (p: Person, i: number) => {
    const li = document.createElement("li");
    li.id = `person-${i}`;
    li.setAttribute("role", "option");
    li.setAttribute("aria-selected", "false");
    li.className = "suggest-option";
    // Como Avatar.astro: el ícono sobre el color de la persona y la foto encima; si no carga, queda el ícono.
    const avatar = Object.assign(document.createElement("span"), { className: "avatar-default" });
    avatar.setAttribute("aria-hidden", "true");
    avatar.style.setProperty("--avatar", avatarColor(p.id));
    avatar.append(document.querySelector<HTMLTemplateElement>("#avatar-icon")!.content.cloneNode(true));
    if (p.avatarUrl) {
      const img = Object.assign(document.createElement("img"), { src: p.avatarUrl, alt: "", referrerPolicy: "no-referrer" });
      img.addEventListener("error", () => (img.hidden = true));
      avatar.append(img);
    }
    const text = Object.assign(document.createElement("span"), { className: "suggest-text" });
    text.append(Object.assign(document.createElement("span"), { className: "suggest-name", textContent: p.name || p.email }));
    if (p.name) text.append(Object.assign(document.createElement("span"), { className: "suggest-email", textContent: p.email }));
    li.append(avatar, text);
    // mousedown: elige antes de que el campo pierda el foco.
    li.addEventListener("mousedown", (e) => {
      e.preventDefault();
      choose(i);
    });
    return li;
  };

  /** Agrega una tanda a la lista; con `reset`, la lista empieza de cero (búsqueda nueva). */
  const render = (data: Page, reset: boolean) => {
    if (reset) {
      people = [];
      list.replaceChildren();
      list.scrollTop = 0;
    }
    list.querySelector(".suggest-more")?.remove();
    const from = people.length;
    people.push(...data.people);
    total = data.total;
    page = data.page;
    list.append(...data.people.map((p, i) => option(p, from + i)));
    if (hasMore()) list.append(Object.assign(document.createElement("li"), { className: "suggest-more", textContent: "Baja para ver más…", role: "presentation" }));
    empty.textContent = `Ninguna cuenta registrada coincide con «${query}».`;
    status.textContent = total ? `${total} ${total === 1 ? "cuenta" : "cuentas"}.` : empty.textContent;
    if (reset) highlight(-1);
    show("results");
    open();
    // Si la primera tanda no llena la lista, no hay scroll que la dispare: se pide la siguiente ya.
    if (hasMore() && list.scrollHeight <= list.clientHeight) more();
  };

  const key = (q: string, p: number) => `${businessId ?? ""}|${q.toLowerCase()}|${p}`;

  const fetchPage = async (q: string, p: number): Promise<Page | null> => {
    const cached = cache.get(key(q, p));
    if (cached) return cached;
    const { data, error } = await actions.searchPeople({ businessId, query: q, page: p }).catch(() => ({ data: undefined, error: new Error("offline") }));
    if (error || !data) return null;
    cache.set(key(q, p), data);
    return data;
  };

  const search = async (q: string) => {
    const ticket = ++request;
    if (!cache.has(key(q, 1))) {
      show("loading");
      status.textContent = "Buscando cuentas…";
      open();
    }
    const data = await fetchPage(q, 1);
    // Solo cuenta la última búsqueda: las respuestas pueden llegar desordenadas.
    if (ticket !== request || !mine()) return;
    if (!data) {
      people = [];
      total = 0;
      empty.textContent = "No se pudo buscar. Escribe su correo completo.";
      status.textContent = empty.textContent;
      show("results");
      return open();
    }
    render(data, true);
  };

  const more = async () => {
    if (loadingMore || !hasMore()) return;
    loadingMore = true;
    const ticket = request;
    const data = await fetchPage(query, page + 1);
    loadingMore = false;
    if (ticket !== request || !mine() || !data) return;
    render(data, false);
  };
  const controller = { more };

  input.addEventListener("input", () => {
    // Lo escrito ya no es la persona elegida.
    personId.value = "";
    clearTimeout(timer);
    query = input.value.trim();
    if (!query) return close();
    // El esqueleto aparece al instante; la consulta espera a que se deje de teclear un momento.
    current = controller;
    if (!cache.has(key(query, 1))) {
      show("loading");
      open();
    }
    timer = setTimeout(() => search(query), 200);
  });

  input.addEventListener("keydown", (e) => {
    if (!mine() || !popover.matches(":popover-open")) return;
    const count = people.length;
    if ((e.key === "ArrowDown" || e.key === "ArrowUp") && count) {
      e.preventDefault();
      const next = (active + (e.key === "ArrowDown" ? 1 : -1) + count) % count;
      highlight(next);
      if (next >= count - 2) more();
    } else if (e.key === "Enter" && active >= 0) {
      e.preventDefault();
      choose(active);
    } else if (e.key === "Escape") {
      // Cierra solo la lista, no el diálogo.
      e.preventDefault();
      e.stopPropagation();
      close();
    }
  });

  input.addEventListener("blur", close);
  input.closest("dialog")?.addEventListener("close", () => {
    close();
    personId.value = "";
  });
  window.addEventListener("resize", close);
  // Al desplazar la página (o el diálogo), la lista (fija) se separaría del campo.
  document.querySelector("main")?.addEventListener("scroll", () => mine() && close(), { passive: true });
  // En captura: el scroll no burbujea. El de la propia lista no cuenta.
  input.closest("dialog")?.addEventListener("scroll", (e) => mine() && !popover.contains(e.target as Node) && close(), { passive: true, capture: true });
}
