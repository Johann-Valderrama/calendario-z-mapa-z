import { afterEach, describe, expect, test } from "vitest";
import { acotarHourHeight, EstadoApp, type CambioEstado } from "./estado";
import { ahora, fijarReloj, interpretarAhora, relojFijo } from "./reloj";
import { AHORA_EJEMPLO, fechasEjemplo } from "./pruebas";

const kit = fechasEjemplo();
const local = (d: Date) => {
  const c = kit.componentes(d);
  return `${c.year}-${String(c.month).padStart(2, "0")}-${String(c.day).padStart(2, "0")} ${String(c.hour).padStart(2, "0")}:${String(c.minute).padStart(2, "0")}`;
};

function nuevo(inicial = {}) {
  fijarReloj(new Date(AHORA_EJEMPLO));
  const e = new EstadoApp(kit, inicial);
  const cambios: CambioEstado[] = [];
  e.suscribir((c) => cambios.push(c));
  return { e, cambios };
}

afterEach(() => fijarReloj(null));

describe("reloj", () => {
  test("fijo, congelado y copia nueva en cada llamada", () => {
    fijarReloj(interpretarAhora(AHORA_EJEMPLO));
    expect(relojFijo()).toBe(true);
    const a = ahora();
    a.setFullYear(1999);
    expect(ahora().toISOString()).toBe("2026-12-09T15:30:00.000Z");
    fijarReloj(null);
    expect(relojFijo()).toBe(false);
  });
  test("--ahora sin zona o inválida da error prescriptivo", () => {
    expect(() => interpretarAhora("2026-12-09T10:30:00")).toThrow(/Qué hacer/);
    expect(() => interpretarAhora("mañana")).toThrow(/ISO 8601/);
    expect(interpretarAhora("2026-12-09T15:30:00Z").getTime()).toBe(new Date(AHORA_EJEMPLO).getTime());
  });
});

describe("modos y toggle-back (A-1.2, A-1.6 a A-1.8)", () => {
  test("arranca en Semana con foco = ahora, sin alinear a lunes", () => {
    const { e } = nuevo();
    expect(e.mode).toBe("week");
    expect(e.previousMode).toBe("week");
    expect(local(e.focusDate)).toBe("2026-12-09 10:30");
    expect(e.diasVisibles().map(local)).toEqual(["09", 10, 11, 12, 13, 14, 15].map((d) => `2026-12-${d} 00:00`));
  });

  test("misma tecla en el modo recién abierto no hace nada (A-1.7)", () => {
    const { e, cambios } = nuevo();
    e.setMode("week");
    expect(e.mode).toBe("week");
    expect(cambios).toHaveLength(0);
  });

  test("Mes y otra vez Mes vuelve a Semana, alineada al lunes", () => {
    const { e, cambios } = nuevo();
    e.setMode("month");
    expect(e.mode).toBe("month");
    expect(local(e.focusDate)).toBe("2026-12-09 10:30");
    e.setMode("month");
    expect(e.mode).toBe("week");
    expect(e.previousMode).toBe("month");
    expect(local(e.focusDate)).toBe("2026-12-07 00:00");
    expect([...cambios[1].campos].sort()).toEqual(["focusDate", "mode"]);
    expect(cambios[1].animacion).toBe(0.15);
    e.setMode("month");
    expect(e.mode).toBe("month");
  });

  test("toggle-back de Flujo a Día y de vuelta", () => {
    const { e } = nuevo();
    e.setMode("day");
    e.setMode("kanban");
    e.setMode("kanban");
    expect(e.mode).toBe("day");
    e.setMode("day");
    expect(e.mode).toBe("kanban");
  });
});

describe("navegación (A-1.9, A-1.10, A-4.8)", () => {
  test("step por modo", () => {
    const { e } = nuevo();
    e.step(1);
    expect(local(e.focusDate)).toBe("2026-12-16 10:30");
    e.setMode("fourDay");
    e.step(-1);
    expect(local(e.focusDate)).toBe("2026-12-12 10:30");
    e.setMode("day");
    e.step(1);
    expect(local(e.focusDate)).toBe("2026-12-13 10:30");
    e.setMode("agenda");
    e.step(1);
    expect(local(e.focusDate)).toBe("2026-12-20 10:30");
    e.setMode("month");
    e.step(1);
    expect(local(e.focusDate)).toBe("2027-01-20 10:30");
    e.setMode("year");
    e.step(-1);
    expect(local(e.focusDate)).toBe("2026-01-20 10:30");
    e.setMode("tasks");
    e.step(1);
    expect(local(e.focusDate)).toBe("2026-01-20 10:30");
  });

  test("goToday: en Semana al lunes de hoy; en Día a ahora", () => {
    const { e } = nuevo();
    e.step(3);
    e.goToday();
    expect(local(e.focusDate)).toBe("2026-12-07 00:00");
    e.setMode("day");
    e.step(5);
    e.goToday();
    expect(local(e.focusDate)).toBe("2026-12-09 10:30");
  });

  test("scrollDays mueve 1 día sin animación", () => {
    const { e, cambios } = nuevo();
    e.scrollDays(-1);
    expect(local(e.focusDate)).toBe("2026-12-08 10:30");
    expect(cambios[0].animacion).toBeNull();
  });
});

describe("zoom (A-3)", () => {
  test("acercar desde 60 y tope en 140", () => {
    const { e, cambios } = nuevo();
    const vistos: number[] = [];
    for (let i = 0; i < 8; i++) {
      e.zoomIn();
      vistos.push(e.hourHeight);
    }
    expect(vistos).toEqual([69, 79, 91, 105, 121, 139, 140, 140]);
    expect(cambios).toHaveLength(7);
    expect(cambios[0].animacion).toBe(0.12);
    expect(e.fontScale).toBe(1.35);
  });

  test("alejar desde 60 y piso en 36; restablecer", () => {
    const { e } = nuevo();
    const vistos: number[] = [];
    for (let i = 0; i < 5; i++) {
      e.zoomOut();
      vistos.push(e.hourHeight);
    }
    expect(vistos).toEqual([52, 45, 39, 36, 36]);
    expect(e.fontScale).toBe(0.9);
    e.zoomReset();
    expect(e.hourHeight).toBe(60);
    expect(e.fontScale).toBe(1);
  });

  test("valor guardado: 0 o ausente = 60, se acota a 36…140 (A-3.7)", () => {
    expect(acotarHourHeight(0)).toBe(60);
    expect(acotarHourHeight(undefined)).toBe(60);
    expect(acotarHourHeight(10)).toBe(36);
    expect(acotarHourHeight(500)).toBe(140);
    expect(nuevo({ hourHeight: 200 }).e.hourHeight).toBe(140);
    expect(nuevo({ hourHeight: 90 }).e.hourHeight).toBe(90);
  });
});

describe("campos libres", () => {
  test("poner emite solo lo que cambió y isEditingSomething", () => {
    const { e, cambios } = nuevo();
    e.poner({ selectedEventId: null });
    expect(cambios).toHaveLength(0);
    e.poner({ editingEventId: "ev001", selectedEventId: "ev001" });
    expect([...cambios[0].campos].sort()).toEqual(["editingEventId", "selectedEventId"]);
    expect(e.isEditingSomething).toBe(true);
    e.poner({ editingEventId: null });
    expect(e.isEditingSomething).toBe(false);
  });

  test("focusDate devuelto es una copia", () => {
    const { e } = nuevo();
    e.focusDate.setFullYear(1999);
    expect(local(e.focusDate)).toBe("2026-12-09 10:30");
  });
});
