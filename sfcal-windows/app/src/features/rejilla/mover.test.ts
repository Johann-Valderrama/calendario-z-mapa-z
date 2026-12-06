import { afterEach, describe, expect, test } from "vitest";
import { fijarReloj } from "../app";
import { appDePrueba, fechasEjemplo } from "../app/pruebas";
import type { CalEvent } from "../modelo";
import {
  altoPrevio, deltaDias, deltaMinutos, etiquetaPrevia, finEstirado, previa, rangoAlSoltar, rangoMovido, superaUmbral,
} from "./mover";

afterEach(() => fijarReloj(null));
const kit = fechasEjemplo();
const COL = 200;
const ev = (start: Date, end: Date): CalEvent => ({
  id: "x", calendarId: "c", accountId: "a", summary: "X", start, end, isAllDay: false, status: "confirmed", pending: false,
});

describe("umbrales (B-2.1, B-2.9)", () => {
  test("mover desde 5 pt de recorrido (distancia, no por eje)", () => {
    expect(superaUmbral("mover", 4.99, 0)).toBe(false);
    expect(superaUmbral("mover", 5, 0)).toBe(true);
    expect(superaUmbral("mover", 3, 4)).toBe(true);
    expect(superaUmbral("mover", 0, -4.9)).toBe(false);
  });
  test("estirar desde 3 pt", () => {
    expect(superaUmbral("estirar", 0, 2.99)).toBe(false);
    expect(superaUmbral("estirar", 0, 3)).toBe(true);
    expect(superaUmbral("estirar", 0, -3)).toBe(true);
  });
});

describe("imán (B-2.2)", () => {
  test("minutos: Int(((dy / hh) · 60 / 15).rounded()) · 15, mitad lejos de cero", () => {
    expect(deltaMinutos(0, 60)).toBe(0);
    expect(deltaMinutos(7.4, 60)).toBe(0);
    expect(deltaMinutos(7.5, 60)).toBe(15);
    expect(deltaMinutos(-7.5, 60)).toBe(-15);
    expect(deltaMinutos(-7.4, 60)).toBe(0);
    expect(Object.is(deltaMinutos(-7.4, 60), -0)).toBe(false);
    expect(deltaMinutos(97, 60)).toBe(90);
    expect(deltaMinutos(765, 60)).toBe(765);
    expect(deltaMinutos(10, 80)).toBe(15);
    expect(deltaMinutos(-200, 60)).toBe(-195);
  });
  test("días: Int((dx / col).rounded()) acotado a las columnas visibles", () => {
    expect(deltaDias(0.49 * COL, COL, 0, 7)).toBe(0);
    expect(deltaDias(0.5 * COL, COL, 0, 7)).toBe(1);
    expect(deltaDias(-0.5 * COL, COL, 3, 7)).toBe(-1);
    expect(deltaDias(1.4 * COL, COL, 0, 7)).toBe(1);
    expect(deltaDias(5 * COL, COL, 5, 7)).toBe(1);
    expect(deltaDias(-2 * COL, COL, 0, 7)).toBe(0);
    expect(deltaDias(3 * COL, COL, 0, 1)).toBe(0);
    expect(deltaDias(9 * COL, COL, 1, 4)).toBe(2);
  });
  test("estirar ignora el horizontal; mover usa los dos", () => {
    expect(previa("estirar", 900, 40, COL, 0, 7, 60)).toEqual({ tipo: "estirar", dDias: 0, dMin: 45 });
    expect(previa("mover", 1.4 * COL, 97, COL, 0, 7, 60)).toEqual({ tipo: "mover", dDias: 1, dMin: 90 });
  });
});

describe("alto y etiqueta provisionales (B-2.3, B-2.10)", () => {
  test("alto = max(18, base + dMin/60 · hh) al estirar; al mover no cambia", () => {
    expect(altoPrevio(74, { tipo: "estirar", dDias: 0, dMin: 45 }, 60)).toBe(119);
    expect(altoPrevio(74, { tipo: "estirar", dDias: 0, dMin: -195 }, 60)).toBe(18);
    expect(altoPrevio(74, { tipo: "estirar", dDias: 0, dMin: 30 }, 80)).toBe(114);
    expect(altoPrevio(59, { tipo: "mover", dDias: 2, dMin: 90 }, 60)).toBe(59);
  });
  test("etiqueta al mover: nuevo inicio y fin; al estirar: fin sin el mínimo de 15 min", () => {
    const e = ev(kit.fecha(2026, 12, 9, 11, 45), kit.fecha(2026, 12, 9, 13, 0));
    expect(etiquetaPrevia(kit, e, null)).toBe("11:45 – 13:00");
    expect(etiquetaPrevia(kit, e, { tipo: "mover", dDias: 1, dMin: -30 })).toBe("11:15 – 12:30");
    expect(etiquetaPrevia(kit, e, { tipo: "estirar", dDias: 0, dMin: 45 })).toBe("11:45 – 13:45");
    expect(etiquetaPrevia(kit, e, { tipo: "estirar", dDias: 0, dMin: -195 })).toBe("11:45 – 09:45");
  });
});

describe("al soltar (B-2.4, B-2.5, B-2.11, B-2.14)", () => {
  test("mover conserva la duración: inicio = addDays(start, d) + min", () => {
    const e = ev(kit.fecha(2026, 12, 9, 14), kit.fecha(2026, 12, 9, 15));
    expect(rangoMovido(kit, e, 1, 90)).toEqual({ start: kit.fecha(2026, 12, 10, 15, 30), end: kit.fecha(2026, 12, 10, 16, 30) });
    expect(rangoAlSoltar(kit, e, { tipo: "mover", dDias: -2, dMin: 0 })).toEqual({ start: kit.fecha(2026, 12, 7, 14), end: kit.fecha(2026, 12, 7, 15) });
  });
  test("mover no se acota a la columna ni a 00:00-24:00", () => {
    const laura = ev(kit.fecha(2026, 12, 9, 11), kit.fecha(2026, 12, 9, 11, 45));
    expect(rangoMovido(kit, laura, 0, 765)).toEqual({ start: kit.fecha(2026, 12, 9, 23, 45), end: kit.fecha(2026, 12, 10, 0, 30) });
    const standup = ev(kit.fecha(2026, 12, 9, 8), kit.fecha(2026, 12, 9, 8, 30));
    expect(rangoMovido(kit, standup, 0, -510)).toEqual({ start: kit.fecha(2026, 12, 8, 23, 30), end: kit.fecha(2026, 12, 9, 0, 0) });
  });
  test("estirar cambia solo el fin, con mínimo inicio + 15 min", () => {
    const e = ev(kit.fecha(2026, 12, 9, 11, 45), kit.fecha(2026, 12, 9, 13));
    expect(finEstirado(e, 45)).toEqual(kit.fecha(2026, 12, 9, 13, 45));
    expect(finEstirado(e, -60)).toEqual(kit.fecha(2026, 12, 9, 12));
    expect(finEstirado(e, -195)).toEqual(kit.fecha(2026, 12, 9, 12));
    expect(rangoAlSoltar(kit, e, { tipo: "estirar", dDias: 0, dMin: -75 })).toEqual({ start: e.start, end: kit.fecha(2026, 12, 9, 12) });
  });
  test("delta cero en ambos ejes: no se escribe", () => {
    const e = ev(kit.fecha(2026, 12, 9, 14), kit.fecha(2026, 12, 9, 15));
    expect(rangoAlSoltar(kit, e, { tipo: "mover", dDias: 0, dMin: 0 })).toBeNull();
    expect(rangoAlSoltar(kit, e, { tipo: "estirar", dDias: 0, dMin: 0 })).toBeNull();
    expect(rangoAlSoltar(kit, e, { tipo: "mover", dDias: 1, dMin: 0 })).not.toBeNull();
  });
});

describe("con el motor de 0d (B-2.12, B-2.13)", () => {
  test("lo que suelta la rejilla llega a moverEvento; un recurrente cambia solo esa instancia", async () => {
    const app = await appDePrueba();
    const standup = app.tienda.event("ev002")!;
    const otra = app.tienda.event("ev001")!;
    const r = rangoAlSoltar(app.fechas, standup, { tipo: "mover", dDias: 1, dMin: 30 })!;
    await app.escrituras.moverEvento(standup, r.start, r.end);
    const movido = app.tienda.event("ev002")!;
    expect([movido.start, movido.end, movido.recurringEventId, movido.pending]).toEqual([kit.fecha(2026, 12, 10, 8, 30), kit.fecha(2026, 12, 10, 9), "standup-rec", false]);
    expect([app.tienda.event("ev001")!.start, app.tienda.event("ev001")!.end]).toEqual([otra.start, otra.end]);
  });
});
