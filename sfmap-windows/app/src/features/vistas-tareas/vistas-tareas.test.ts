import { describe, expect, it } from "vitest";
import type { TareaDia } from "../fuentes-dia";
import { backlogAbierto, controlEn, elegirVista, grupos, hechosAbiertos, abrirBacklog, abrirHechos, pulsarControl, registrarControles, vistaElegida } from ".";

const tarea = (id: string, dia: string | null, extra: Partial<TareaDia> = {}): TareaDia => ({
  id, contenido: id, prioridad: 4, dia, hora: null, frente: null, frenteId: null, etiquetas: [], estado: null, ...extra,
});
const nombres = (g: ReturnType<typeof grupos>) => g.map(([n, ts]) => `${n}:${ts.map((t) => t.id).join(",")}`);
const HOY = "2026-12-05";
const sinCerradas = new Set<string>();

describe("grupos de la vista Hoy (VistasTareas.swift:17-21)", () => {
  const ts = [
    tarea("a", "2026-12-05", { prioridad: 2, hora: "15:00" }),
    tarea("b", "2026-12-05", { prioridad: 1 }),
    tarea("c", "2026-12-05", { prioridad: 2, hora: "09:00" }),
    tarea("d", "2026-12-02"),
    tarea("e", "2026-12-05", { estado: "Haciendo" }),
    tarea("f", "2026-12-04", { estado: "Haciendo" }),
    tarea("g", "2026-12-06"),
    tarea("h", null),
    tarea("i", "2026-12-05", { prioridad: 2, hora: "09:00", contenido: "a" }),
  ];
  it("En curso, Vencidas y Hoy, ordenadas por prioridad, hora y contenido; lo demas no entra", () => {
    expect(nombres(grupos(ts, HOY, "hoy", sinCerradas))).toEqual(["En curso:e,f", "Vencidas:d", "Hoy:b,i,c,a"]);
  });
  it("una tarea cerrada sale de todos los grupos", () => {
    expect(nombres(grupos(ts, HOY, "hoy", new Set(["e", "b"])))).toEqual(["En curso:f", "Vencidas:d", "Hoy:i,c,a"]);
  });
  it("los tres grupos salen aunque esten vacios (el pintor los salta)", () => {
    expect(grupos([], HOY, "hoy", sinCerradas).map(([n]) => n)).toEqual(["En curso", "Vencidas", "Hoy"]);
  });
});

describe("grupos de 7 dias y Todo", () => {
  const ts = [
    tarea("a", "2026-12-11"),
    tarea("b", "2026-12-12"),
    tarea("c", "2026-12-05"),
    tarea("d", "2026-12-01"),
    tarea("e", "2027-01-30"),
    tarea("f", null),
    tarea("g", "2026-12-08", { estado: "Haciendo" }),
  ];
  it("7 dias: de lo vencido a hoy+6, un grupo por dia con su nombre", () => {
    expect(nombres(grupos(ts, HOY, "siete", sinCerradas))).toEqual(["Vencidas · 2026-12-01:d", "Hoy:c", "2026-12-08:g", "2026-12-11:a"]);
  });
  it("Todo: tambien lo lejano; lo que no tiene fecha no entra en los grupos", () => {
    expect(nombres(grupos(ts, HOY, "todo", sinCerradas))).toEqual([
      "Vencidas · 2026-12-01:d", "Hoy:c", "2026-12-08:g", "2026-12-11:a", "2026-12-12:b", "2027-01-30:e",
    ]);
  });
  it("hoy mas seis es el ultimo dia de 7 dias, sin contar el septimo", () => {
    expect(grupos([tarea("x", "2026-12-11"), tarea("y", "2026-12-12")], HOY, "siete", sinCerradas).map(([n]) => n)).toEqual(["2026-12-11"]);
  });
});

describe("estado de la vista y controles", () => {
  it("la vista elegida se recuerda y una desconocida cae en Hoy", () => {
    expect(vistaElegida()).toBe("hoy");
    elegirVista("todo");
    expect(vistaElegida()).toBe("todo");
    elegirVista("hoy");
  });
  it("pulsar un control cambia la vista o alterna el pliegue", () => {
    pulsarControl("siete");
    expect(vistaElegida()).toBe("siete");
    pulsarControl("hechos");
    expect(hechosAbiertos()).toBe(true);
    pulsarControl("backlog");
    expect(backlogAbierto()).toBe(true);
    pulsarControl("hechos");
    expect(hechosAbiertos()).toBe(false);
    abrirBacklog(false);
    abrirHechos(false);
    elegirVista("hoy");
  });
  it("el control se halla por la caja que registro el pintor, en el widget que toca", () => {
    registrarControles("w1", [{ id: "hoy", caja: { x: 10, y: 10, width: 95, height: 32 } }, { id: "hechos", caja: { x: 10, y: 300, width: 200, height: 30 } }]);
    expect(controlEn("w1", { x: 20, y: 20 })?.id).toBe("hoy");
    expect(controlEn("w1", { x: 20, y: 310 })?.id).toBe("hechos");
    expect(controlEn("w1", { x: 300, y: 20 })).toBeNull();
    expect(controlEn("otro", { x: 20, y: 20 })).toBeNull();
  });
});
