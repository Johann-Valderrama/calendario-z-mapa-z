import { afterEach, describe, expect, test } from "vitest";
import { fijarReloj } from "../app";
import { appDePrueba, fechasEjemplo } from "../app/pruebas";
import type { CalEvent } from "../modelo";
import { claveDia, diasConEventos, filasDelMes, LETRAS_DIAS } from "./anio";

afterEach(() => fijarReloj(null));
const kit = fechasEjemplo();

describe("filasDelMes (A-8.6)", () => {
  test.each([
    [1, 5],
    [2, 5],
    [3, 6],
    [8, 6],
    [11, 6],
    [12, 5],
  ])("mes %i: %i filas", (mes, filas) => {
    expect(filasDelMes(kit, kit.fecha(2026, mes, 1))).toHaveLength(filas);
  });

  test("los días de otros meses son null y los del mes van en orden", () => {
    const filas = filasDelMes(kit, kit.fecha(2026, 2, 1));
    expect(filas[0].map((d) => (d ? kit.componentes(d).day : null))).toEqual([null, null, null, null, null, null, 1]);
    const dias = filas.flat().filter((d): d is Date => d !== null);
    expect(dias.map((d) => kit.componentes(d).day)).toEqual(Array.from({ length: 28 }, (_, i) => i + 1));
    expect(filas[4][6]).toBeNull();
  });

  test("hay entre 4 y 6 filas en cualquier mes de 2024 a 2028", () => {
    for (let y = 2024; y <= 2028; y++) {
      for (let m = 1; m <= 12; m++) {
        const n = filasDelMes(kit, kit.fecha(y, m, 1)).length;
        expect(n).toBeGreaterThanOrEqual(4);
        expect(n).toBeLessThanOrEqual(6);
      }
    }
  });
});

test("letras de la semana (A-8.5)", () => {
  expect(LETRAS_DIAS.join(" ")).toBe("L M X J V S D");
});

describe("diasConEventos (A-8.8)", () => {
  test("el fixture: el día de inicio de cada evento no-Objetivo, contra otro cálculo de la fecha", async () => {
    const app = await appDePrueba();
    const calendarios = app.tienda.calendars;
    const objetivo = calendarios.find((c) => c.summary.toLowerCase().startsWith("objetivo"))!;
    const esperado = new Set<string>();
    for (const cal of calendarios) {
      if (cal.id === objetivo.id) continue;
      for (const e of app.tienda.eventsByCalendar[cal.id] ?? []) {
        esperado.add(e.start.toLocaleDateString("en-CA", { timeZone: "America/Bogota" }));
      }
    }
    const obtenido = diasConEventos(kit, app.tienda.visibleCalendars(), app.tienda.eventsByCalendar);
    expect([...obtenido].sort()).toEqual([...esperado].sort());
    expect(obtenido.size).toBeGreaterThan(5);
  });

  test("un evento multi-día solo marca su día de inicio (defecto del original)", async () => {
    const app = await appDePrueba();
    const cal = app.tienda.calendars.find((c) => c.summary === "Personal")!;
    const e: CalEvent = {
      id: "x", calendarId: cal.id, accountId: cal.accountId, summary: "viaje", status: "confirmed", pending: false,
      start: kit.fecha(2027, 3, 10), end: kit.fecha(2027, 3, 14), isAllDay: true,
    };
    const dias = diasConEventos(kit, [cal], { [cal.id]: [e] });
    expect([...dias]).toEqual(["2027-03-10"]);
  });

  test("un calendario oculto o de Objetivo no marca nada", async () => {
    const app = await appDePrueba();
    const objetivo = app.tienda.calendars.find((c) => c.summary.toLowerCase().startsWith("objetivo"))!;
    const soloObjetivo = diasConEventos(kit, [objetivo], app.tienda.eventsByCalendar);
    expect(soloObjetivo.size).toBe(0);
    const personal = app.tienda.calendars.find((c) => c.summary === "Personal")!;
    app.tienda.toggleCalendar(personal.id);
    const sinPersonal = diasConEventos(kit, app.tienda.visibleCalendars(), app.tienda.eventsByCalendar);
    const conTodo = diasConEventos(kit, app.tienda.calendars, app.tienda.eventsByCalendar);
    expect(sinPersonal.size).toBeLessThan(conTodo.size);
  });

  test("claveDia usa la zona de la app, no la del equipo (23:30 de Bogotá ya es el día siguiente en UTC)", () => {
    expect(claveDia(kit, kit.fecha(2026, 12, 9, 23, 30))).toBe("2026-12-09");
    expect(claveDia(kit, kit.fecha(2026, 12, 9, 0, 0))).toBe("2026-12-09");
  });
});
