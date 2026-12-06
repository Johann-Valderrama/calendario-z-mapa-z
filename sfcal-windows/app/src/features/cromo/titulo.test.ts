import { afterEach, describe, expect, test } from "vitest";
import { fijarReloj, MODOS } from "../app";
import { appDePrueba, fechasEjemplo } from "../app/pruebas";
import { partesDelTitulo, tituloDelModo } from "./titulo";

afterEach(() => fijarReloj(null));
const kit = fechasEjemplo();

describe("título por modo (A-1.13)", () => {
  test("Año = el año; Mes, Agenda y 4 días = mes completo capitalizado + año", () => {
    const foco = kit.fecha(2026, 11, 29, 9);
    expect(tituloDelModo("year", foco, kit)).toBe("2026");
    expect(tituloDelModo("month", foco, kit)).toBe("Noviembre 2026");
    expect(tituloDelModo("agenda", foco, kit)).toBe("Noviembre 2026");
    expect(tituloDelModo("fourDay", foco, kit)).toBe("Noviembre 2026");
  });

  test("Día = 'Domingo 29 de noviembre'; Tareas y Flujo son fijos", () => {
    const foco = kit.fecha(2026, 11, 29, 9);
    expect(tituloDelModo("day", foco, kit)).toBe("Domingo 29 de noviembre");
    expect(tituloDelModo("tasks", foco, kit)).toBe("Tareas");
    expect(tituloDelModo("kanban", foco, kit)).toBe("Flujo");
  });

  test("cada modo da un título y los 8 están cubiertos", () => {
    for (const m of MODOS) expect(tituloDelModo(m.id, kit.fecha(2026, 12, 9, 10), kit).length).toBeGreaterThan(0);
  });
});

describe("título de Semana (A-1.14)", () => {
  test("usa el mes del jueves de la semana lunes-domingo del foco, aunque la ventana empiece otro día", () => {
    expect(tituloDelModo("week", kit.fecha(2026, 11, 30, 9), kit)).toBe("Diciembre 2026");
    expect(tituloDelModo("week", kit.fecha(2026, 12, 6, 9), kit)).toBe("Diciembre 2026");
    expect(tituloDelModo("week", kit.fecha(2026, 11, 1, 9), kit)).toBe("Octubre 2026");
    expect(tituloDelModo("month", kit.fecha(2026, 11, 1, 9), kit)).toBe("Noviembre 2026");
  });
});

describe("partes del título (A-1.15)", () => {
  test("2+ palabras con la última numérica y modo distinto de Día: mes en negrita y año en light", () => {
    expect(partesDelTitulo("month", "Diciembre 2026")).toEqual({ principal: "Diciembre", anio: "2026" });
    expect(partesDelTitulo("week", "Diciembre 2026")).toEqual({ principal: "Diciembre", anio: "2026" });
  });

  test("Año (una sola palabra), Día, Tareas y Flujo van enteros en negrita", () => {
    expect(partesDelTitulo("year", "2026")).toEqual({ principal: "2026", anio: null });
    expect(partesDelTitulo("day", "Domingo 29 de noviembre")).toEqual({ principal: "Domingo 29 de noviembre", anio: null });
    expect(partesDelTitulo("tasks", "Tareas")).toEqual({ principal: "Tareas", anio: null });
  });

  test("en modo Día no se parte aunque el título termine en número", () => {
    expect(partesDelTitulo("day", "Algo 2026")).toEqual({ principal: "Algo 2026", anio: null });
  });
});

describe("el título sigue al estado de la app", () => {
  test("Semana arranca con el foco sin alinear: el título usa el jueves de la semana lunes-domingo (A-1.2, A-1.14)", async () => {
    const app = await appDePrueba();
    expect(app.estado.mode).toBe("week");
    expect(tituloDelModo(app.estado.mode, app.estado.focusDate, app.fechas)).toBe("Diciembre 2026");
  });
});
