// Validación en el navegador de los formularios de acceso.
// Los mensajes de cada campo vienen de sus atributos data-*:
//   data-required-message  → campo vacío
//   data-minlength-message → menos caracteres que `minlength`
//   data-match / data-match-message → debe coincidir con el campo de ese `name`

import { isBusy, setBusy } from "./busy";

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

const notice = document.querySelector<HTMLElement>("[data-auth-notice]");

/**
 * Mensaje del envío: se anuncia y recibe el foco, así quien usa lector de pantalla no queda perdido. Un error va en rojo
 * (role="alert"); un aviso (`info`, p. ej. «Te enviamos un correo») va en el color de aviso (role="status").
 */
function showNotice(message: string, info = false) {
  if (!notice) return;
  notice.classList.toggle("notice-error", !info);
  notice.setAttribute("role", info ? "status" : "alert");
  notice.textContent = message;
  if (message) notice.focus();
}

function getError(input: HTMLInputElement, form: HTMLFormElement): string {
  const value = input.value.trim();

  if (!value) return input.dataset.requiredMessage ?? "Completa este campo";

  if (input.type === "email" && !EMAIL_PATTERN.test(value)) {
    return "Ingresa un correo válido, por ejemplo nombre@correo.com";
  }

  if (input.minLength > 0 && input.value.length < input.minLength) {
    return input.dataset.minlengthMessage ?? `Debe tener al menos ${input.minLength} caracteres`;
  }

  if (input.dataset.match) {
    const other = form.elements.namedItem(input.dataset.match) as HTMLInputElement | null;
    if (other && input.value !== other.value) {
      return input.dataset.matchMessage ?? "Los valores no coinciden";
    }
  }

  return "";
}

function validate(input: HTMLInputElement, form: HTMLFormElement): boolean {
  const error = getError(input, form);
  const errorElement = document.getElementById(`${input.id}-error`);

  if (error) input.setAttribute("aria-invalid", "true");
  else input.removeAttribute("aria-invalid");
  if (errorElement) errorElement.textContent = error;

  return !error;
}

document.querySelectorAll<HTMLFormElement>("form[data-auth-form]").forEach((form) => {
  const inputs = [...form.querySelectorAll<HTMLInputElement>("input.input")];

  inputs.forEach((input) => {
    // Al salir de un campo solo se valida si ya tiene algo escrito, para no marcar error antes de tiempo.
    input.addEventListener("blur", () => {
      if (input.value) validate(input, form);
    });

    input.addEventListener("input", () => {
      if (input.getAttribute("aria-invalid") === "true") validate(input, form);

      // Si cambia la contraseña, se revisa de nuevo el campo que debe coincidir con ella.
      inputs
        .filter((other) => other.dataset.match === input.name && other.value)
        .forEach((other) => validate(other, form));
    });
  });

  form.addEventListener("submit", (event) => {
    event.preventDefault();
    if (isBusy(form.querySelector("button[type=submit]"))) return;

    const invalid = inputs.filter((input) => !validate(input, form));
    if (invalid.length > 0) {
      invalid[0].focus();
      return;
    }

    void submit(form);
  });
});

// Error que llega en la URL (?error=…, p. ej. un enlace vencido): se anuncia al cargar.
if (notice?.textContent?.trim()) notice.focus();
// Sin JavaScript al enviar, el aviso del correo llega en la URL (?aviso=…): también se espera la confirmación.
if (notice?.getAttribute("role") === "status" && notice.textContent?.trim()) waitForConfirmation();

/**
 * Tras crear la cuenta, espera a que la persona confirme su correo: el enlace abre otra pestaña que deja la sesión en
 * las cookies de este navegador. Esa pestaña (/auth/confirmada) avisa por BroadcastChannel: esta responde, entra a
 * /app y la otra se cierra (esta no puede: tiene historial atrás). De respaldo, pregunta por la sesión cada 4 s
 * mientras está a la vista.
 * shortcut: si confirma en otro dispositivo, aquí no hay sesión y no pasa nada (entra con «Iniciar sesión»).
 */
function waitForConfirmation() {
  let done = false;
  const enter = () => {
    done = true;
    clearInterval(timer);
    window.location.assign("/app");
  };
  const channel = new BroadcastChannel("caja-confirmar-correo");
  channel.onmessage = (event) => {
    if (event.data !== "confirmada" || done) return;
    channel.postMessage("voy");
    enter();
  };
  const check = async () => {
    if (done || document.hidden) return;
    try {
      const response = await fetch("/api/auth/session", { headers: { Accept: "application/json" } });
      if (!response.ok || !(await response.json()).signedIn) return;
      enter();
    } catch {}
  };
  const timer = setInterval(check, 4000);
  document.addEventListener("visibilitychange", check);
  window.addEventListener("focus", check);
}

/** Envía el formulario al endpoint de acceso y sigue su respuesta: redirige o muestra el mensaje. */
async function submit(form: HTMLFormElement) {
  const button = form.querySelector<HTMLButtonElement>("button[type=submit]");
  setBusy(button, true, "Un momento…");
  showNotice("");
  try {
    const response = await fetch(form.action, { method: "POST", body: new FormData(form), headers: { Accept: "application/json" } });
    const result: { redirect?: string; message?: string; info?: boolean } = await response.json();
    if (result.redirect) {
      window.location.assign(result.redirect);
      return;
    }
    showNotice(result.message ?? "No pudimos completar el acceso. Intenta de nuevo.", result.info);
    if (result.info) waitForConfirmation();
  } catch {
    showNotice("No hay conexión. Revisa tu internet e intenta de nuevo.");
  }
  setBusy(button, false);
}
