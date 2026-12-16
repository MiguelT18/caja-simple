// Filas de «Invitar empleados»: una por persona, con su puesto, sucursal y turno. Puro para poder probarlo; la acción
// (actions/employees.ts › inviteEmployees) convierte el error en el aviso del formulario.
import { z } from "astro/zod";

export const DEFAULT_JOB = "Integrante";
export const MAX_INVITES = 10;

export interface InviteForm {
  invitePerson: string[];
  invitePersonId: string[];
  inviteJob: string[];
  inviteBranch: string[];
  inviteShift: string[];
  /** «mesero» o «caja»; solo en restaurantes. */
  inviteRole?: string[];
}

export interface InviteRow {
  person: string;
  personId: string | null;
  email: string;
  jobTitle: string;
  branchId: string;
  shiftId: string;
  handlesCash: boolean;
}

const uuid = z.uuid();

/** Valida y une las filas. Devuelve el primer problema como «Persona N: …», o las filas listas para insertar. */
export function inviteRowsFrom(input: InviteForm, shifts: { id: string; branchId: string }[]): { rows: InviteRow[] } | { error: string } {
  const people = input.invitePerson.map((p) => p.trim());
  if (!people.some(Boolean)) return { error: "Escribe a quién quieres invitar." };
  if (people.length > MAX_INVITES) return { error: `Invita hasta ${MAX_INVITES} personas por vez.` };
  const seen = new Set<string>();
  const rows: InviteRow[] = [];
  for (const [i, person] of people.entries()) {
    // Con varias filas, el aviso dice cuál; con una, la frase sola.
    const at = (message: string) => ({ error: people.length > 1 ? `Persona ${i + 1}: ${message}` : message[0].toUpperCase() + message.slice(1) });
    // Elegida entre las sugerencias: se invita por la cuenta. Si no, lo escrito tiene que ser un correo.
    const personId = uuid.safeParse(input.invitePersonId[i]).success ? input.invitePersonId[i] : null;
    const email = personId ? "" : person.toLowerCase();
    const jobTitle = (input.inviteJob[i] ?? "").trim() || DEFAULT_JOB;
    const branchId = input.inviteBranch[i] ?? "";
    const shiftId = input.inviteShift[i] ?? "";
    if (!person) return at(`escribe su nombre o su correo, o quita la fila.`);
    if (!personId && !z.email().safeParse(email).success) return at(`elígela de la lista o escribe su correo completo.`);
    if (seen.has(personId ?? email)) return { error: `Invitaste dos veces a ${person}.` };
    if (jobTitle.length > 60) return at(`el puesto es muy largo (máximo 60 caracteres).`);
    const shift = shifts.find((s) => s.id === shiftId);
    if (!shift) return at(`elige un turno.`);
    if (shift.branchId !== branchId) return at(`ese turno es de otra sucursal.`);
    seen.add(personId ?? email);
    const waiter = input.inviteRole?.[i] === "mesero";
    rows.push({ person, personId, email, jobTitle: waiter && jobTitle === DEFAULT_JOB ? "Mesero" : jobTitle, branchId, shiftId, handlesCash: !waiter });
  }
  return { rows };
}
