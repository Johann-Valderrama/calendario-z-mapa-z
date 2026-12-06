import { afterEach, describe, expect, test } from "vitest";
import { fijarReloj } from "../app";
import { appDePrueba, fechasEjemplo } from "../app/pruebas";
import {
  anchoColumna, bloquesDelDia, cajaHorizontal, diaCorto, filaTodoElDia, horaInicialScroll, HORAS_COMPLETAS, yAhora,
  type Horas,
} from "./geometria";
import { activarRejilla } from "./index";
import { tareasDelFixture } from "./prueba/tareas-prueba";

afterEach(() => fijarReloj(null));
const kit = fechasEjemplo();
const ENCUADRE: Horas = { lo: 5, hi: 21 };

const SEMANA_CON_TAREAS: [number, string, number, number, number, number][] = [
  [0, "ev002", 180, 29, 0, 1],
  [0, "ev026", 285, 44, 1, 2],
  [0, "ev015", 360, 44, 0, 2],
  [0, "ev016", 405, 74, 0, 1],
  [0, "ev008", 540, 59, 0, 2],
  [0, "ev009", 570, 59, 1, 2],
  [0, "tmp-ejemplo-pendiente", 660, 59, 0, 1],
  [0, "task-t01", 240, 89, 0, 2],
  [0, "task-t02", 360, 29, 1, 2],
  [1, "ev010", 240, 89, 0, 3],
  [1, "ev011", 270, 29, 1, 3],
  [1, "ev012", 300, 59, 1, 3],
  [1, "task-t05", 300, 29, 2, 3],
  [2, "ev027", 420, 29, 0, 1],
  [2, "task-t13", 720, 44, 0, 1],
  [3, "ev018", -60, 89, 0, 1],
  [3, "ev028", 270, 29, 0, 1],
  [4, "ev029", 750, 29, 0, 1],
  [4, "task-t15", 420, 29, 0, 1],
  [5, "ev030", 150, 59, 0, 1],
  [6, "ev031", 225, 44, 0, 1],
];

describe("bloques de la semana (encuadre del --snapshot)", async () => {
  const app = await appDePrueba();
  const dias = app.estado.diasVisibles();
  const tareas = tareasDelFixture(kit);
  const tareasDe = (d: Date) => tareas.filter((t) => t.hasTime && t.due && kit.isSameDay(t.due, d));
  const filas = dias.flatMap((d, i) => {
    const r = bloquesDelDia(kit, d, app.tienda.events(d), tareasDe(d), ENCUADRE, 60);
    return [
      ...r.eventos.map((b) => [i, b.evento.id, b.y, b.alto, b.columna, b.columnas]),
      ...r.tareas.map((b) => [i, `task-${b.tarea.id}`, b.y, b.alto, b.columna, b.columnas]),
    ];
  });

  test("la semana arranca hoy (miércoles 9), no el lunes (A-1.2)", () => {
    expect(app.estado.mode).toBe("week");
    expect(dias.map((d) => kit.dayNum(d))).toEqual(["9", "10", "11", "12", "13", "14", "15"]);
  });
  test("cada evento y tarea visible con su y, alto y columna", () => {
    const orden = (l: unknown[][]) => [...l].sort((a, b) => `${a[0]}${a[1]}`.localeCompare(`${b[0]}${b[1]}`));
    expect(orden(filas)).toEqual(orden(SEMANA_CON_TAREAS));
  });
});

describe("bloques con el día completo (app normal)", async () => {
  const app = await appDePrueba();
  const [mie, , vie, sab] = app.estado.diasVisibles();
  test("sin fuente de tareas, cada evento ocupa la columna completa", () => {
    const r = bloquesDelDia(kit, mie, app.tienda.events(mie), [], HORAS_COMPLETAS, 60);
    const e = r.eventos.find((b) => b.evento.id === "ev026")!;
    expect([e.y, e.alto, e.columna, e.columnas]).toEqual([585, 44, 0, 1]);
  });
  test("evento que cruza medianoche: recortado en cada día (A-5.18)", () => {
    const v = bloquesDelDia(kit, vie, app.tienda.events(vie), [], HORAS_COMPLETAS, 60).eventos.find((b) => b.evento.id === "ev013")!;
    const s = bloquesDelDia(kit, sab, app.tienda.events(sab), [], HORAS_COMPLETAS, 60).eventos.find((b) => b.evento.id === "ev013")!;
    expect([v.y, v.alto]).toEqual([1320, 119]);
    expect([s.y, s.alto]).toEqual([0, 89]);
  });
  test("alto mínimo 20 y duración mínima de 20 min (A-5.19)", () => {
    const e = { ...app.tienda.event("ev002")!, id: "corto", end: kit.fecha(2026, 12, 9, 8, 5) };
    const [b] = bloquesDelDia(kit, mie, [e], [], HORAS_COMPLETAS, 36).eventos;
    expect(b.alto).toBe(20);
    const [b2] = bloquesDelDia(kit, mie, [e], [], HORAS_COMPLETAS, 140).eventos;
    expect(b2.alto).toBeCloseTo(140 / 3 - 1, 6);
  });
  test("los de todo el día y los de calendarios Objetivo no entran al grid (A-5.17)", () => {
    const ids = bloquesDelDia(kit, mie, app.tienda.events(mie), [], HORAS_COMPLETAS, 60).eventos.map((b) => b.evento.id);
    expect(ids).not.toContain("ev007");
    expect(ids).toHaveLength(7);
  });
});

describe("medidas", () => {
  test("ancho de columna y caja horizontal (A-5.4, C-11.8)", () => {
    expect(anchoColumna(1363, 7)).toBeCloseTo((1363 - 56) / 7, 9);
    expect(anchoColumna(300, 7)).toBe(40);
    const col = (1363 - 56) / 7;
    const c = cajaHorizontal(1, 2, 3, col);
    expect(c.x).toBeCloseTo(56 + col + 2 + 2 * ((col - 4) / 3), 9);
    expect(c.ancho).toBeCloseTo((col - 4) / 3 - 2, 9);
  });
  test("línea de ahora y scroll inicial (A-6.2, A-5.5)", () => {
    const ahora = kit.fecha(2026, 12, 9, 10, 30);
    expect(yAhora(kit, ahora, HORAS_COMPLETAS, 60)).toBe(630);
    expect(yAhora(kit, ahora, ENCUADRE, 60)).toBe(330);
    expect(yAhora(kit, kit.fecha(2026, 12, 9, 10, 30, 30), HORAS_COMPLETAS, 79)).toBeCloseTo(10.5083333 * 79, 4);
    expect(yAhora(kit, kit.fecha(2026, 12, 9, 22, 0), ENCUADRE, 60)).toBeNull();
    expect(horaInicialScroll(kit, ahora)).toBe(8);
    expect(horaInicialScroll(kit, kit.fecha(2026, 12, 9, 1, 0))).toBe(0);
  });
  test("día corto sin punto (A-1.17)", () => {
    const dias = Array.from({ length: 7 }, (_, i) => kit.fecha(2026, 12, 9 + i));
    expect(dias.map((d) => diaCorto(kit, d))).toEqual(["mié", "jue", "vie", "sáb", "dom", "lun", "mar"]);
  });
});

describe("fila de todo el día (A-5.12 a A-5.14, D-6.4)", () => {
  test("sin contenido no se pinta", () => {
    expect(filaTodoElDia([[], []], [[], []], false)).toBeNull();
  });
  test("máximo 3, eventos primero, tareas en el hueco y '+N más'", () => {
    const [a, b, c] = filaTodoElDia([["e1", "e2", "e3", "e4"], ["e1", "e2"], []], [["t1"], ["t1", "t2"], []], false)!;
    expect(a).toEqual({ eventos: ["e1", "e2", "e3"], tareas: [], exceso: 2, boton: true });
    expect(b).toEqual({ eventos: ["e1", "e2"], tareas: ["t1"], exceso: 1, boton: true });
    expect(c).toEqual({ eventos: [], tareas: [], exceso: 0, boton: false });
  });
  test("desplegada: todo y '− menos' en columnas con más de 3", () => {
    const [a, b] = filaTodoElDia([["e1", "e2", "e3", "e4"], ["e1"]], [["t1"], []], true)!;
    expect(a).toEqual({ eventos: ["e1", "e2", "e3", "e4"], tareas: ["t1"], exceso: 0, boton: true });
    expect(b.boton).toBe(false);
  });
});

test("registra day, fourDay y week con sus teclas y los alias D y W (A-2.2, A-2.3)", async () => {
  const app = await appDePrueba();
  const quitar = activarRejilla(app);
  for (const id of ["day", "fourDay", "week"] as const) expect(app.vistas.vista(id)?.montar).toBeTypeOf("function");
  expect(app.vistas.vista("day")?.alias).toEqual(["D"]);
  expect(app.vistas.vista("week")?.alias).toEqual(["W"]);
  expect(app.vistas.vista("day")?.tecla).toBe("5");
  quitar();
  expect(app.vistas.vista("week")).toBeNull();
});
