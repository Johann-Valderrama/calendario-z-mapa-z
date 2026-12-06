import { afterEach, describe, expect, test } from "vitest";
import { fijarReloj } from "../app";
import { appDePrueba, fechasEjemplo } from "../app/pruebas";
import type { CalEvent, TodoTask } from "../modelo";
import { HORIZONTE, seccionesDeAgenda } from "./agenda";

afterEach(() => fijarReloj(null));
const kit = fechasEjemplo();
const ev = (id: string, h: number, dur: number, todoElDia = false): CalEvent => ({
  id, calendarId: "c", accountId: "a", summary: id, start: kit.fecha(2026, 12, 9, h), end: kit.fecha(2026, 12, 9, h + dur),
  isAllDay: todoElDia, status: "confirmed", pending: false,
});
const tarea = (id: string): TodoTask => ({ id, content: id, description: "", labels: [], hasTime: false, priority: 1, pendingDone: false });
const sinTareas = () => ({ conHora: [], sinHora: [] });

describe("seccionesDeAgenda (A-9.1, A-9.4)", () => {
  test("45 días desde el foco; los vacíos no aparecen", () => {
    const e9 = ev("a", 8, 1);
    const todos = seccionesDeAgenda(kit, kit.fecha(2026, 12, 9, 15), (d) => (kit.isSameDay(d, e9.start) ? [e9] : []), sinTareas);
    expect(todos.map((s) => kit.componentes(s.dia).day)).toEqual([9]);
    let consultados = 0;
    seccionesDeAgenda(kit, kit.fecha(2026, 12, 9, 15), () => (consultados++, []), sinTareas);
    expect(consultados).toBe(HORIZONTE);
  });

  test("el primer día es startOfDay(foco) y el último, 44 días después", () => {
    const vistos: Date[] = [];
    seccionesDeAgenda(kit, kit.fecha(2026, 12, 9, 15), (d) => (vistos.push(d), [ev("x", 1, 1)]), sinTareas);
    expect(vistos[0].getTime()).toBe(kit.fecha(2026, 12, 9).getTime());
    expect(vistos[44].getTime()).toBe(kit.fecha(2027, 1, 22).getTime());
  });

  test("un día solo con tareas aparece, y el orden es todo el día, tareas (sin hora y luego con hora), con hora", () => {
    const [s] = seccionesDeAgenda(
      kit, kit.fecha(2026, 12, 9),
      () => [ev("hora", 9, 1), ev("dia", 0, 24, true)],
      () => ({ conHora: [tarea("t-hora")], sinHora: [tarea("t-sin")] }),
      1,
    );
    expect(s.todoElDia.map((e) => e.id)).toEqual(["dia"]);
    expect(s.tareas.map((t) => t.id)).toEqual(["t-sin", "t-hora"]);
    expect(s.conHora.map((e) => e.id)).toEqual(["hora"]);
    const [solo] = seccionesDeAgenda(kit, kit.fecha(2026, 12, 9), () => [], () => ({ conHora: [], sinHora: [tarea("t")] }), 1);
    expect(solo.tareas).toHaveLength(1);
  });

  test("con la tienda del fixture hay varios días con contenido dentro del horizonte", async () => {
    const app = await appDePrueba();
    const s = seccionesDeAgenda(app.fechas, app.estado.focusDate, (d) => app.tienda.events(d), (d) => app.ranuras.tareasDelDia(d));
    expect(s.length).toBeGreaterThan(5);
    expect(s.length).toBeLessThanOrEqual(HORIZONTE);
  });
});
