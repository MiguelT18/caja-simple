import { describe, expect, it } from "vitest";
import { inviteRowsFrom, type InviteForm } from "./invites";

const A = "00000000-0000-4000-8000-00000000000a";
const B = "00000000-0000-4000-8000-00000000000b";
const ANA = "00000000-0000-4000-8000-0000000000a1";
const shifts = [
  { id: "10000000-0000-4000-8000-000000000001", branchId: A },
  { id: "10000000-0000-4000-8000-000000000002", branchId: B },
];
const form = (rows: Partial<{ person: string; personId: string; job: string; branch: string; shift: string }>[]): InviteForm => ({
  invitePerson: rows.map((r) => r.person ?? ""),
  invitePersonId: rows.map((r) => r.personId ?? ""),
  inviteJob: rows.map((r) => r.job ?? ""),
  inviteBranch: rows.map((r) => r.branch ?? A),
  inviteShift: rows.map((r) => r.shift ?? shifts[0].id),
});

describe("inviteRowsFrom", () => {
  it("une las filas: por cuenta o por correo, con «Integrante» si no hay puesto", () => {
    const result = inviteRowsFrom(form([{ person: "Ana Pérez", personId: ANA }, { person: "Bea@Gmail.com", job: "Caja" }]), shifts);
    expect(result).toEqual({
      rows: [
        { person: "Ana Pérez", personId: ANA, email: "", jobTitle: "Integrante", branchId: A, shiftId: shifts[0].id, handlesCash: true },
        { person: "Bea@Gmail.com", personId: null, email: "bea@gmail.com", jobTitle: "Caja", branchId: A, shiftId: shifts[0].id, handlesCash: true },
      ],
    });
  });

  it("un mesero no maneja la caja y, sin puesto, se llama «Mesero»", () => {
    const result = inviteRowsFrom({ ...form([{ person: "a@b.com" }]), inviteRole: ["mesero"] }, shifts);
    expect("rows" in result && result.rows[0]).toMatchObject({ jobTitle: "Mesero", handlesCash: false });
  });

  it("sin cuenta elegida, exige un correo completo y nombra la fila", () => {
    expect(inviteRowsFrom(form([{ person: "x@y.com" }, { person: "Ana" }]), shifts)).toEqual({ error: "Persona 2: elígela de la lista o escribe su correo completo." });
  });

  it("no deja invitar dos veces a la misma persona", () => {
    expect(inviteRowsFrom(form([{ person: "Ana", personId: ANA }, { person: "Ana", personId: ANA }]), shifts)).toEqual({ error: "Invitaste dos veces a Ana." });
  });

  it("el turno tiene que ser de la sucursal de la fila", () => {
    expect(inviteRowsFrom(form([{ person: "x@y.com", shift: shifts[1].id }]), shifts)).toEqual({ error: "Ese turno es de otra sucursal." });
    expect(inviteRowsFrom(form([{ person: "x@y.com", shift: "" }]), shifts)).toEqual({ error: "Elige un turno." });
  });

  it("sin nadie escrito, lo pide", () => {
    expect(inviteRowsFrom(form([{ person: " " }]), shifts)).toEqual({ error: "Escribe a quién quieres invitar." });
  });
});
