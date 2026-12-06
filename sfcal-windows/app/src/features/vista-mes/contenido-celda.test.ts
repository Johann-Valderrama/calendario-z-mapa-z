import { afterEach, describe, expect, test } from "vitest";
import { fijarReloj } from "../app";
import { appDePrueba } from "../app/pruebas";
import type { CalEvent, TodoTask } from "../modelo";
import { contenidoDeCelda } from "./contenido-celda";

afterEach(() => fijarReloj(null));

const tarea = (id: string, hasTime: boolean): TodoTask => ({
  id, content: id, description: "", labels: [], hasTime, priority: 1, pendingDone: false,
});
const sinTareas = { conHora: [], sinHora: [] };

describe("contenidoDeCelda (A-7.5, A-7.6, A-7.10, D-6.5)", () => {
  test("celdas del fixture como en la referencia del Mac (7, 9 y 13 de diciembre)", async () => {
    const app = await appDePrueba();
    const k = app.fechas;
    const celda = (d: number) => contenidoDeCelda(app.tienda.events(k.fecha(2026, 12, d)), sinTareas, k.fecha(2026, 12, d), k);

    const d7 = celda(7);
    expect(d7.eventos.map((e) => e.summary)).toEqual(["Cumpleaños de Ana", "Standup", "Pago de servicios"]);
    expect(d7.desborde).toBe(0);

    const d9 = celda(9);
    expect(d9.eventos.map((e) => e.summary)).toEqual(["Standup", "Entrevista", "1:1 con Laura"]);
    expect(d9.desborde).toBe(4);

    const d13 = celda(13);
    expect(d13.eventos.map((e) => e.summary)).toEqual(["Pago de servicios"]);
    expect(d13.desborde).toBe(0);
  });

  test("el todo-el-día multi-día aparece en cada día que cubre", async () => {
    const app = await appDePrueba();
    const k = app.fechas;
    for (const d of [10, 11, 12]) {
      const c = contenidoDeCelda(app.tienda.events(k.fecha(2026, 12, d)), sinTareas, k.fecha(2026, 12, d), k);
      expect(c.eventos[0].summary).toBe("Conferencia AgentConf");
      expect(c.eventos[0].isAllDay).toBe(true);
    }
  });

  test("A-7.10: un evento con hora que empezó el día anterior no se pinta en las celdas siguientes", async () => {
    const app = await appDePrueba();
    const k = app.fechas;
    const noche: CalEvent = {
      id: "noche", calendarId: "x", accountId: "x", summary: "Vuelo nocturno", isAllDay: false, status: "confirmed",
      start: k.fecha(2026, 12, 14, 22), end: k.fecha(2026, 12, 15, 6), pending: false,
    };
    const dia14 = contenidoDeCelda([noche], sinTareas, k.fecha(2026, 12, 14), k);
    const dia15 = contenidoDeCelda([noche], sinTareas, k.fecha(2026, 12, 15), k);
    expect(dia14.eventos).toHaveLength(1);
    expect(dia15.eventos).toHaveLength(0);
    expect(dia15.desborde).toBe(0);
  });

  test("D-6.5: las tareas llenan el espacio que dejan los eventos (sin hora primero) y el resto suma al desborde", async () => {
    const app = await appDePrueba();
    const k = app.fechas;
    const dia = k.fecha(2026, 12, 13);
    const tareas = { sinHora: [tarea("a", false), tarea("b", false)], conHora: [tarea("c", true), tarea("d", true)] };
    const c = contenidoDeCelda(app.tienda.events(dia), tareas, dia, k);
    expect(c.tareas.map((t) => t.id)).toEqual(["a", "b"]);
    expect(c.desborde).toBe(2);
  });

  test("con 3 eventos las tareas no caben y todas cuentan en el desborde", async () => {
    const app = await appDePrueba();
    const k = app.fechas;
    const dia = k.fecha(2026, 12, 9);
    const c = contenidoDeCelda(app.tienda.events(dia), { sinHora: [tarea("a", false)], conHora: [] }, dia, k);
    expect(c.tareas).toEqual([]);
    expect(c.desborde).toBe(5);
  });
});
