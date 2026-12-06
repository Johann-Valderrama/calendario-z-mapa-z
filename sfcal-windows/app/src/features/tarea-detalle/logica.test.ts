import { describe, expect, it } from "vitest";
import { fechasEjemplo } from "../app/pruebas";
import type { TodoTask } from "../modelo";
import {
  armarCambios, armarNuevaTarea, BANDEJA, cargarDetalle, colocarPopover, DURACIONES, etiquetasVisibles, filasDe4,
  calcularDue, prioridadApi, prioridadUI, recortar, resumenComposer, type DatosComposer,
} from "./logica";

const kit = fechasEjemplo();

describe("calcularDue (M8i-2)", () => {
  it("con hora descarta los segundos del selector; sin hora es el inicio del día", () => {
    const dia = kit.fecha(2026, 12, 15);
    expect(calcularDue(kit, dia, true, kit.fecha(2026, 12, 9, 15, 0, 57)).getTime()).toBe(kit.fecha(2026, 12, 15, 15, 0).getTime());
    expect(calcularDue(kit, dia, false, kit.fecha(2026, 12, 9, 15, 0, 57)).getTime()).toBe(dia.getTime());
  });
});

const tarea = (p: Partial<TodoTask> = {}): TodoTask => ({
  id: "t1", content: "Llamar a mamá", description: "", labels: [], hasTime: false, priority: 1, pendingDone: false, ...p,
});

const composer = (p: Partial<DatosComposer> = {}): DatosComposer => ({
  content: "Pagar", descripcion: "", projectId: null, prioridadUI: 4, etiquetas: new Set(), dia: kit.fecha(2026, 12, 9, 10, 30),
  conHora: false, hora: kit.fecha(2026, 12, 9, 10, 30), duracion: 30, ...p,
});

describe("D-8.7 y D-7.5 prioridades", () => {
  it("P1 a P4 de la pantalla son 4 a 1 de la API (5 − P)", () => {
    expect([1, 2, 3, 4].map(prioridadApi)).toEqual([4, 3, 2, 1]);
  });
  it("D-7.5: 5 − clamp(prioridad, 1, 4): una prioridad fuera de rango se acota", () => {
    expect([0, 1, 2, 3, 4, 9].map(prioridadUI)).toEqual([4, 4, 3, 2, 1, 1]);
  });
});

describe("D-7.3 y D-8.8 duraciones", () => {
  it("15, 30, 45, 60, 90 y 120 minutos", () => {
    expect(DURACIONES).toEqual([15, 30, 45, 60, 90, 120]);
  });
});

describe("D-8.9 etiquetas", () => {
  it("la unión de las de Todoist y las elegidas, sin repetir y en orden alfabético", () => {
    expect(etiquetasVisibles(["rapido", "compras"], new Set(["llamada", "compras"]))).toEqual(["compras", "llamada", "rapido"]);
  });
  it("chips en filas de 4", () => {
    expect(filasDe4(["a", "b", "c", "d", "e", "f"])).toEqual([["a", "b", "c", "d"], ["e", "f"]]);
    expect(filasDe4([])).toEqual([]);
  });
});

describe("D-8.11 resumen", () => {
  it("sin hora y sin etiquetas: el día 'd MMM' y el doble ' · · ' antes de 'se proyecta'", () => {
    expect(resumenComposer(kit, composer(), BANDEJA)).toBe("→ 📥 Bandeja de entrada · P4 · 9 dic · · se proyecta a Google/Apple");
  });
  it("con hora: 'HH:mm · <n>m' en lugar del día; con etiquetas: '@a @b' ordenadas", () => {
    const r = resumenComposer(kit, composer({ conHora: true, duracion: 45, prioridadUI: 1, etiquetas: new Set(["rapido", "compras"]) }), "Trabajo");
    expect(r).toBe("→ Trabajo · P1 · 10:30 · 45m · @compras @rapido · · se proyecta a Google/Apple");
  });
});

describe("D-8.13 y D-8.14 crear", () => {
  it("sin hora: due = inicio del día, hasTime falso, sin duración, prioridad API 5 − P, sin proyecto = Bandeja", () => {
    const n = armarNuevaTarea(kit, composer({ prioridadUI: 2, descripcion: "nota" }));
    expect(n).toEqual({
      content: "Pagar", description: "nota", projectId: undefined, priority: 3, labels: [], due: kit.fecha(2026, 12, 9), hasTime: false, durationMin: undefined,
    });
  });
  it("con hora: due = inicio del día + los minutos del selector, con duración y proyecto", () => {
    const n = armarNuevaTarea(kit, composer({ conHora: true, hora: kit.fecha(2031, 1, 1, 14, 15), duracion: 90, projectId: "p9", etiquetas: new Set(["b", "a"]) }));
    expect(n.due).toEqual(kit.fecha(2026, 12, 9, 14, 15));
    expect(n).toMatchObject({ hasTime: true, durationMin: 90, projectId: "p9", labels: ["a", "b"] });
  });
  it("el título no se recorta aquí: lo decide createTask (título vacío = no crea nada)", () => {
    expect(armarNuevaTarea(kit, composer({ content: "  " })).content).toBe("  ");
  });
});

describe("D-7.5 cargar el detalle", () => {
  const ahora = kit.fecha(2026, 12, 9, 10, 30);
  it("título, prioridad, fecha y hora de la tarea con hora, y la duración", () => {
    const d = cargarDetalle(tarea({ priority: 4, due: kit.fecha(2026, 12, 11, 17, 0), hasTime: true, durationMin: 60 }), ahora);
    expect(d).toMatchObject({ content: "Llamar a mamá", prioridadUI: 1, conHora: true, duracion: 60 });
    expect(d.dia).toEqual(kit.fecha(2026, 12, 11, 17, 0));
    expect(d.hora).toEqual(kit.fecha(2026, 12, 11, 17, 0));
  });
  it("duración = durationMin ?? 30; sin hora, la hora del selector es 'ahora'", () => {
    const d = cargarDetalle(tarea({ due: kit.fecha(2026, 12, 11), hasTime: false }), ahora);
    expect(d).toMatchObject({ conHora: false, duracion: 30, prioridadUI: 4 });
    expect(d.hora).toEqual(ahora);
  });
  it("sin due: el día es 'ahora' y no hay hora", () => {
    const d = cargarDetalle(tarea(), ahora);
    expect(d.dia).toEqual(ahora);
    expect(d.conHora).toBe(false);
  });
});

describe("D-7.6 guardar el detalle", () => {
  const base = tarea({ content: "Original", due: kit.fecha(2026, 12, 11, 17), hasTime: true, durationMin: 45 });
  const datos = (p = {}) => ({ ...cargarDetalle(base, kit.fecha(2026, 12, 9, 10, 30)), ...p });
  it("recorta espacios del título; si queda vacío conserva el original", () => {
    expect(armarCambios(kit, base, datos({ content: "  Nuevo  " })).content).toBe("Nuevo");
    expect(armarCambios(kit, base, datos({ content: "   " })).content).toBe("Original");
  });
  it("due = inicio del día + minutos del selector si hay hora; sin hora, sin duración", () => {
    const c = armarCambios(kit, base, datos({ dia: kit.fecha(2026, 12, 12, 3), hora: kit.fecha(2020, 5, 5, 8, 5) }));
    expect(c.due).toEqual(kit.fecha(2026, 12, 12, 8, 5));
    expect(c).toMatchObject({ hasTime: true, durationMin: 45 });
    const s = armarCambios(kit, base, datos({ conHora: false }));
    expect(s).toMatchObject({ hasTime: false, durationMin: undefined });
    expect(s.due).toEqual(kit.fecha(2026, 12, 11));
  });
  it("la fecha nunca queda en nil y no se mandan descripción ni etiquetas", () => {
    const c = armarCambios(kit, tarea(), cargarDetalle(tarea(), kit.fecha(2026, 12, 9, 10, 30)));
    expect(c.due).toBeInstanceOf(Date);
    expect(c).not.toHaveProperty("description");
    expect(c).not.toHaveProperty("labels");
  });
  it("prioridad en la escala de la API", () => {
    expect(armarCambios(kit, base, datos({ prioridadUI: 1 })).priority).toBe(4);
  });
});

describe("recortar (TrimmingCharacters .whitespaces)", () => {
  it("quita espacios y tabuladores, no saltos de línea", () => {
    expect(recortar(" \t hola \t")).toBe("hola");
    expect(recortar("\nhola\n")).toBe("\nhola\n");
  });
});

describe("D-6.12 posición del popover", () => {
  const caja = { left: 400, top: 300, width: 120, height: 26 };
  it("flecha a la derecha del bloque; si no cabe, a la izquierda", () => {
    expect(colocarPopover(caja, 380, 120, 1600, 1120, "derecha").lado).toBe("derecha");
    expect(colocarPopover({ ...caja, left: 1400 }, 380, 120, 1600, 1120, "derecha").lado).toBe("izquierda");
  });
  it("debajo de la pastilla; si no cabe, encima", () => {
    expect(colocarPopover(caja, 380, 120, 1600, 1120, "abajo").lado).toBe("abajo");
    expect(colocarPopover({ ...caja, top: 1050 }, 380, 120, 1600, 1120, "abajo").lado).toBe("arriba");
  });
  it("la flecha apunta al centro del ancla, acotada a las esquinas", () => {
    const c = colocarPopover(caja, 380, 120, 1600, 1120, "derecha");
    expect(c.y + c.flecha).toBeCloseTo(313, 0);
  });
});
