import { afterEach, describe, expect, test } from "vitest";
import { fijarReloj } from "../app";
import { appDePrueba, fechasEjemplo } from "../app/pruebas";
import type { CalEvent, CalendarInfo } from "../modelo";
import { diaDeReferencia, hitosDeLaBanda, tinteDe } from "./hitos";

afterEach(() => fijarReloj(null));
const kit = fechasEjemplo();

const cal = (id: string, summary: string): CalendarInfo => ({ id, accountId: "personal", summary, bgColorHex: "#f6bf26", fgColorHex: "#000000", accessRole: "owner", isPrimary: false });
const dia9 = (id: string, calendarId: string, summary: string): CalEvent => ({
  id, calendarId, accountId: "personal", summary, start: kit.fecha(2026, 12, 8), end: kit.fecha(2026, 12, 11), isAllDay: true, status: "confirmed", pending: false,
});

describe("diaDeReferencia (A-10.2)", () => {
  const foco = kit.fecha(2026, 12, 20, 8), hoy = kit.fecha(2026, 12, 9, 10, 30);
  test("modo Día: el foco; cualquier otro: hoy", () => {
    expect(diaDeReferencia("day", foco, hoy)).toBe(foco);
    for (const m of ["year", "month", "week", "fourDay", "agenda", "tasks", "kanban"] as const) expect(diaDeReferencia(m, foco, hoy)).toBe(hoy);
  });
});

describe("hitosDeLaBanda sobre el fixture de ejemplo (A-10.1, A-10.5)", () => {
  test("semana: los dos hitos de 'Objetivo de la semana' que cubren el 9 de dic., nivel SEMANA", async () => {
    const app = await appDePrueba();
    expect(hitosDeLaBanda(app).map((h) => [h.nivel, h.evento.summary])).toEqual([["SEMANA", "Lanzar beta"], ["SEMANA", "Preparar el taller de productividad"]]);
  });

  test("modo Día con foco 20 dic.: solo el de mes completo; sin cobertura, ninguno", async () => {
    const app = await appDePrueba();
    app.estado.poner({ focusDate: kit.fecha(2026, 12, 20) });
    app.estado.setMode("day");
    expect(hitosDeLaBanda(app).map((h) => h.evento.summary)).toEqual(["Lanzar beta"]);
    app.estado.poner({ focusDate: kit.fecha(2027, 2, 15) });
    expect(hitosDeLaBanda(app)).toEqual([]);
    app.estado.setMode("week");
    expect(hitosDeLaBanda(app)).toHaveLength(2);
  });

  test("un calendario 'Objetivo' oculto no aporta hitos", async () => {
    const app = await appDePrueba();
    const objetivo = app.tienda.calendars.find((c) => c.summary.startsWith("Objetivo"));
    app.tienda.toggleCalendar(objetivo!.id);
    expect(hitosDeLaBanda(app)).toEqual([]);
  });

  test("niveles por el nombre (sin distinguir mayúsculas), orden MES, SEMANA, DÍA y solo calendarios que EMPIEZAN por Objetivo", async () => {
    const app = await appDePrueba();
    const nuevos = [cal("x-dia", "OBJETIVO del día"), cal("x-mes", "Objetivo del mes"), cal("x-sem", "OBJETIVO SEMANAL"), cal("x-no", "Mis objetivos")];
    app.tienda.aplicarSync({
      calendars: [...app.tienda.calendars, ...nuevos],
      eventsByCalendar: { ...Object.fromEntries(Object.entries(app.tienda.eventsByCalendar).map(([k, v]) => [k, [...v]])), ...Object.fromEntries(nuevos.map((c) => [c.id, [dia9(`e-${c.id}`, c.id, c.summary)]])) },
    });
    const h = hitosDeLaBanda(app);
    expect(h.map((x) => x.nivel)).toEqual(["MES", "SEMANA", "SEMANA", "SEMANA", "DÍA"]);
    expect(h.map((x) => x.evento.summary)).not.toContain("Mis objetivos");
    expect(h[0].evento.summary).toBe("Objetivo del mes");
  });
});

describe("tinteDe (A-10.6)", () => {
  test("DÍA dorado; MES y SEMANA morado", () => {
    expect(tinteDe("DÍA")).toBe("gold");
    expect(tinteDe("MES")).toBe("accent");
    expect(tinteDe("SEMANA")).toBe("accent");
  });
});
