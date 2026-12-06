import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { fijarReloj } from "../app";
import { fechasEjemplo } from "../app/pruebas";
import type { TodoTask } from "../modelo";
import { entornoTodoist, type Entorno } from "../todoist/pruebas";
import { cubosDeTareas, etiquetaFecha, nombreProyecto, nombreProyectoDetalle, prioridadApi, prioridadUi } from "./cubos";

const kit = fechasEjemplo();
const HOY = kit.fecha(2026, 12, 9, 10, 30);
const t = (id: string, o: Partial<TodoTask> = {}): TodoTask => ({ id, content: id, description: "", labels: [], hasTime: false, priority: 1, pendingDone: false, ...o });

describe("cubosDeTareas (D-9.2 a D-9.5)", () => {
  it("D-9.3: los límites contra el inicio de hoy, y los cubos vacíos no salen", () => {
    const tareas = [
      t("ayer", { due: kit.fecha(2026, 12, 8, 23, 59) }),
      t("hoy0", { due: kit.fecha(2026, 12, 9) }),
      t("hoy23", { due: kit.fecha(2026, 12, 9, 23, 59) }),
      t("man", { due: kit.fecha(2026, 12, 10) }),
      t("pas", { due: kit.fecha(2026, 12, 11) }),
      t("mas7", { due: kit.fecha(2026, 12, 16, 23, 59) }),
      t("mas8", { due: kit.fecha(2026, 12, 17) }),
      t("sin"),
    ];
    const c = cubosDeTareas(kit, tareas, HOY);
    expect(c.map((x) => [x.id, x.tasks.map((y) => y.id)])).toEqual([
      ["v", ["ayer"]], ["h", ["hoy0", "hoy23"]], ["m", ["man"]], ["p", ["pas", "mas7"]], ["d", ["mas8"]], ["s", ["sin"]],
    ]);
    expect(cubosDeTareas(kit, [t("x", { due: kit.fecha(2026, 12, 9) })], HOY).map((x) => x.id)).toEqual(["h"]);
    expect(cubosDeTareas(kit, [], HOY)).toEqual([]);
  });

  it("D-9.4: una tarea de hoy con hora ya pasada sigue en HOY", () => {
    const c = cubosDeTareas(kit, [t("a", { due: kit.fecha(2026, 12, 9, 7, 30), hasTime: true })], HOY);
    expect(c.map((x) => x.id)).toEqual(["h"]);
  });

  it("D-9.3: solo VENCIDAS es rojo y los títulos son los del original", () => {
    const c = cubosDeTareas(kit, [t("a", { due: kit.fecha(2026, 12, 1) }), t("b"), t("c", { due: kit.fecha(2027, 1, 5) })], HOY);
    expect(c.map((x) => [x.titulo, x.esVencidas])).toEqual([["VENCIDAS", true], ["DESPUÉS", false], ["SIN FECHA", false]]);
  });
});

describe("etiquetaFecha (D-9.11)", () => {
  it("vencida, hoy, mañana, otro día y con hora", () => {
    expect(etiquetaFecha(kit, t("a", { due: kit.fecha(2026, 12, 7) }), true, HOY)).toBe("Venció 7 dic");
    expect(etiquetaFecha(kit, t("a", { due: kit.fecha(2026, 12, 9) }), false, HOY)).toBe("Hoy");
    expect(etiquetaFecha(kit, t("a", { due: kit.fecha(2026, 12, 9, 9), hasTime: true }), false, HOY)).toBe("Hoy 09:00");
    expect(etiquetaFecha(kit, t("a", { due: kit.fecha(2026, 12, 10, 10), hasTime: true }), false, HOY)).toBe("Mañana 10:00");
    expect(etiquetaFecha(kit, t("a", { due: kit.fecha(2026, 12, 11, 17), hasTime: true }), false, HOY)).toBe("Viernes · 11 dic 17:00");
    expect(etiquetaFecha(kit, t("a", { due: kit.fecha(2027, 1, 5) }), false, HOY)).toBe("Martes · 5 ene");
    expect(etiquetaFecha(kit, t("a"), false, HOY)).toBeNull();
  });
});

describe("proyecto y prioridad", () => {
  const proy = [{ id: "p1", name: "Casa" }];
  it("D-9.12 y D-9.15: sin proyecto o no encontrado, Bandeja", () => {
    expect(nombreProyecto(proy, t("a", { projectId: "p1" }))).toBe("Casa");
    expect(nombreProyecto(proy, t("a"))).toBe("📥 Bandeja");
    expect(nombreProyecto(proy, t("a", { projectId: "zz" }))).toBe("📥 Bandeja");
    expect(nombreProyectoDetalle(proy, t("a"))).toBe("📥 Bandeja de entrada");
  });
  it("D-2.3 y D-7.5: P1 = API 4; prioridad fuera de 1 a 4 se recorta", () => {
    expect([1, 2, 3, 4].map(prioridadApi)).toEqual([4, 3, 2, 1]);
    expect([4, 3, 2, 1, 0, 9].map(prioridadUi)).toEqual([1, 2, 3, 4, 4, 1]);
  });
});

describe("con el estado real de Todoist (servidor falso + fixture de ejemplo)", () => {
  let e: Entorno;
  beforeEach(async () => { e = await entornoTodoist(); await e.estado.syncTodoist(); });
  afterEach(async () => { await e.srv.cerrar(); fijarReloj(null); });

  it("la referencia: Vencidas 2, Hoy 3, Mañana 1, Próximos 7 días 3, Después 2, Sin fecha 4, en su orden", () => {
    const c = cubosDeTareas(e.app.fechas, e.estado.allTasks, HOY);
    expect(c.map((x) => `${x.titulo} ${x.tasks.length}`)).toEqual([
      "VENCIDAS 2", "HOY 3", "MAÑANA 1", "PRÓXIMOS 7 DÍAS 3", "DESPUÉS 2", "SIN FECHA 4",
    ]);
    const nombres = c.map((x) => x.tasks.map((y) => y.content));
    expect(nombres[0]).toEqual(["Pagar factura de luz", "Regar las plantas"]);
    expect(nombres[1]).toEqual(["Comprar regalo de Ana", "Escribir el informe", "Llamar al contador"]);
    expect(nombres[3]).toEqual(["Enviar reporte semanal", "Mudanza de oficina", "Llamar a mamá"]);
  });
});
