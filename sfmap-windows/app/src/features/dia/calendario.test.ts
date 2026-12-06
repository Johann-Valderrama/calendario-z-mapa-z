import { describe, expect, it } from "vitest";
import { canWrite, duration, isObjetivo, nivelObjetivo } from "./calendario";

describe("NucleoCalendario (Dia/NucleoCalendario.swift:29-61)", () => {
  it("nivelObjetivo: semana antes que mes, y DIA para todo lo demas", () => {
    expect(nivelObjetivo({ summary: "Objetivo del mes" })).toBe("MES");
    expect(nivelObjetivo({ summary: "Objetivo de la SEMANA" })).toBe("SEMANA");
    expect(nivelObjetivo({ summary: "Objetivo del día" })).toBe("DÍA");
    expect(nivelObjetivo({ summary: "Objetivo" })).toBe("DÍA");
    expect(nivelObjetivo({ summary: "Objetivo semana y mes" })).toBe("SEMANA");
    expect(nivelObjetivo({ summary: "Reunión" })).toBe("DÍA");
  });
  it("isObjetivo: empieza por 'objetivo' sin mayusculas, no lo contiene", () => {
    expect(isObjetivo({ summary: "Objetivo del día" })).toBe(true);
    expect(isObjetivo({ summary: "OBJETIVO mes" })).toBe(true);
    expect(isObjetivo({ summary: "Mi objetivo" })).toBe(false);
    expect(isObjetivo({ summary: "" })).toBe(false);
  });
  it("canWrite: solo owner o writer", () => {
    expect(["owner", "writer", "reader", "freeBusyReader", ""].map((accessRole) => canWrite({ accessRole }))).toEqual([true, true, false, false, false]);
  });
  it("duration: segundos entre inicio y fin, negativa si el fin es anterior", () => {
    const t = (iso: string) => new Date(iso);
    expect(duration({ start: t("2026-03-19T10:00:00Z"), end: t("2026-03-19T11:30:00Z") })).toBe(5400);
    expect(duration({ start: t("2026-03-19T10:00:00Z"), end: t("2026-03-19T10:00:00Z") })).toBe(0);
    expect(duration({ start: t("2026-03-19T10:00:00Z"), end: t("2026-03-19T09:59:00Z") })).toBe(-60);
  });
});
