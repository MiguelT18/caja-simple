import { describe, expect, it } from "vitest";
import { addDays, boliviaNow, inShiftWindow, inRange, formatTime, lastWeek, openFrom, openUntil, parseRange, parseTime, shiftNames, shiftPeriod, periodStart, shiftProgress, toneOf } from "./dates";

const at = (minutes: number) => ({ date: "2026-11-03", minutes });
const params = (q: string) => new URLSearchParams(q);

describe("addDays y lastWeek", () => {
  it("cruza meses y años", () => {
    expect(addDays("2026-12-31", 1)).toBe("2027-01-01");
    expect(addDays("2026-03-01", -1)).toBe("2026-02-28");
  });
  it("da los 7 días que terminan en el día pedido", () => {
    expect(lastWeek("2026-11-03")).toEqual(["2026-10-28", "2026-10-29", "2026-10-30", "2026-10-31", "2026-11-01", "2026-11-02", "2026-11-03"]);
  });
});

describe("boliviaNow", () => {
  it("usa UTC−4 aunque en UTC ya sea el día siguiente", () => {
    expect(boliviaNow(new Date("2026-11-04T02:30:00Z"))).toEqual({ date: "2026-11-03", minutes: 22 * 60 + 30 });
  });
});

describe("inShiftWindow", () => {
  const day = { start: "07:00", end: "14:00" };
  const night = { start: "22:00", end: "06:00" };
  const m15 = { early: 15, late: 0 };
  it("abre `early` minutos antes y hasta `late` después del cierre", () => {
    expect(inShiftWindow(day, m15, at(6 * 60 + 44))).toBe(false);
    expect(inShiftWindow(day, m15, at(6 * 60 + 45))).toBe(true);
    expect(inShiftWindow(day, m15, at(13 * 60 + 59))).toBe(true);
    expect(inShiftWindow(day, m15, at(14 * 60))).toBe(false);
    expect(inShiftWindow(day, undefined, at(6 * 60 + 30))).toBe(true);
    expect(inShiftWindow(day, undefined, at(14 * 60 + 29))).toBe(true);
    expect(inShiftWindow(day, undefined, at(14 * 60 + 30))).toBe(false);
  });
  it("cruza la medianoche", () => {
    expect(inShiftWindow(night, m15, at(23 * 60))).toBe(true);
    expect(inShiftWindow(night, m15, at(3 * 60))).toBe(true);
    expect(inShiftWindow(night, m15, at(12 * 60))).toBe(false);
    expect(inShiftWindow({ start: "08:33", end: "15:00" }, undefined, at(21 * 60 + 11))).toBe(false);
  });
  it("con márgenes que cubren el día, siempre abre", () => {
    expect(inShiftWindow({ start: "00:00", end: "23:00" }, { early: 240, late: 240 }, at(23 * 60 + 30))).toBe(true);
  });
  it("openFrom y openUntil dan la vuelta a la medianoche", () => {
    expect(openFrom({ start: "00:10" }, m15)).toBe("23:55");
    expect(openFrom({ start: "08:33" })).toBe("08:03");
    expect(openUntil({ end: "23:50" })).toBe("00:20");
  });
});

describe("shiftProgress", () => {
  it("sigue contando un turno nocturno abierto ayer", () => {
    const p = shiftProgress({ start: "22:00", end: "06:00" }, "2026-11-02", at(60));
    expect(p).toEqual({ elapsed: 180, total: 480, late: false });
  });
});

describe("parseRange", () => {
  const end = "2026-11-03";
  it("sin parámetros, los últimos 7 días", () => {
    expect(parseRange(params(""), end)).toEqual({ from: "2026-10-28", to: end, days: 7 });
  });
  it("ignora fechas inválidas", () => {
    expect(parseRange(params("desde=2026-02-30&hasta=hola"), end)).toEqual({ from: "2026-10-28", to: end, days: 7 });
  });
  it("da vuelta un rango al revés", () => {
    expect(parseRange(params("desde=2026-11-03&hasta=2026-11-01"), end)).toEqual({ from: "2026-11-01", to: "2026-11-03", days: 3 });
  });
  it("recorta al máximo de días desde «hasta»", () => {
    expect(parseRange(params("desde=2025-01-01&hasta=2026-11-03"), end, 92)).toEqual({ from: addDays(end, -91), to: end, days: 92 });
  });
});

describe("periodStart", () => {
  it("da el día, el lunes de la semana o el 1 del mes", () => {
    expect(periodStart("2026-11-04", "dia")).toBe("2026-11-04");
    expect(periodStart("2026-11-04", "semana")).toBe("2026-11-02"); // miércoles → lunes
    expect(periodStart("2026-11-08", "semana")).toBe("2026-11-02"); // domingo → lunes anterior
    expect(periodStart("2026-11-02", "semana")).toBe("2026-11-02");
    expect(periodStart("2026-11-04", "mes")).toBe("2026-11-01");
  });
});

describe("rango con hora", () => {
  it("lee las horas válidas y completa la que falta", () => {
    const r = parseRange(params("desde=2026-11-01&hasta=2026-11-03&desdeHora=08:30"), "2026-11-03");
    expect([r.fromTime, r.toTime]).toEqual(["08:30", "23:59"]);
    expect(parseRange(params("desdeHora=25:00&hastaHora=18:00"), "2026-11-03").fromTime).toBe("00:00");
    expect(parseRange(params(""), "2026-11-03").fromTime).toBeUndefined();
  });

  it("incluye los extremos y deja fuera lo de antes o después", () => {
    const r = { from: "2026-11-01", to: "2026-11-03", fromTime: "08:00", toTime: "18:00" };
    expect(inRange(r, "2026-11-01", "08:00")).toBe(true);
    expect(inRange(r, "2026-11-01", "07:59")).toBe(false);
    expect(inRange(r, "2026-11-02", "23:00")).toBe(true);
    expect(inRange(r, "2026-11-03", "18:01")).toBe(false);
    expect(inRange({ from: "2026-11-01", to: "2026-11-03" }, "2026-11-03", "23:59")).toBe(true);
  });
});

describe("toneOf", () => {
  it("mañana de 5 a 12, tarde de 12 a 19 y noche el resto", () => {
    expect(["04:59", "05:00", "11:59", "12:00", "18:59", "19:00", "23:30", "00:00"].map(toneOf)).toEqual([
      "night", "morning", "morning", "afternoon", "afternoon", "night", "night", "night",
    ]);
  });
});

describe("parseTime", () => {
  it("entiende las horas como se escriben", () => {
    expect(parseTime("8")).toBe("08:00");
    expect(parseTime("830")).toBe("08:30");
    expect(parseTime("0830")).toBe("08:30");
    expect(parseTime("8:30")).toBe("08:30");
    expect(parseTime("8.30")).toBe("08:30");
    expect(parseTime("8:3")).toBe("08:30");
    expect(parseTime(" 20h ")).toBe("20:00");
    expect(parseTime("23:59")).toBe("23:59");
  });

  it("rechaza lo que no es una hora del día", () => {
    for (const text of ["", "24", "25:00", "8:60", "abc", "12345", "13 pm", "0 am", "a. m."]) expect(parseTime(text)).toBeNull();
  });

  it("entiende las horas de 12 horas con a. m. y p. m.", () => {
    expect(parseTime("8 pm")).toBe("20:00");
    expect(parseTime("8:30 p. m.")).toBe("20:30");
    expect(parseTime("8:30p.m.")).toBe("20:30");
    expect(parseTime("830 am")).toBe("08:30");
    expect(parseTime("12 a. m.")).toBe("00:00");
    expect(parseTime("12:15 p. m.")).toBe("12:15");
    expect(parseTime("11:59 P.M.")).toBe("23:59");
    expect(parseTime("7 a")).toBe("07:00");
  });
});

describe("formatTime", () => {
  it("muestra la hora en 12 o 24 horas y vuelve a leerse igual", () => {
    expect(formatTime("14:30", "12")).toBe("2:30 p. m.");
    expect(formatTime("00:05", "12")).toBe("12:05 a. m.");
    expect(formatTime("12:00", "12")).toBe("12:00 p. m.");
    expect(formatTime("08:00", "24")).toBe("08:00");
    for (const t of ["00:00", "06:45", "12:00", "19:15", "23:59"]) expect(parseTime(formatTime(t, "12"))).toBe(t);
  });
});

describe("shiftPeriod y shiftNames", () => {
  it("nombra el turno por su hora de inicio", () => {
    expect(shiftPeriod("00:00")).toBe("Madrugada");
    expect(shiftPeriod("04:59")).toBe("Madrugada");
    expect(shiftPeriod("05:00")).toBe("Mañana");
    expect(shiftPeriod("11:59")).toBe("Mañana");
    expect(shiftPeriod("12:00")).toBe("Tarde");
    expect(shiftPeriod("18:59")).toBe("Tarde");
    expect(shiftPeriod("19:00")).toBe("Noche");
    expect(shiftPeriod("23:30")).toBe("Noche");
  });

  it("agrega la hora solo cuando dos caen en la misma franja", () => {
    expect(shiftNames(["07:00", "14:00", "21:00"])).toEqual(["Mañana", "Tarde", "Noche"]);
    expect(shiftNames(["07:00", "10:00", "15:00"])).toEqual(["Mañana 07:00", "Mañana 10:00", "Tarde"]);
    expect(shiftNames(["02:00", "22:00"])).toEqual(["Madrugada", "Noche"]);
  });
});
