import { afterEach, describe, expect, test } from "vitest";
import { fijarReloj, nuevoDraftEvent } from "../app";
import { appDePrueba } from "../app/pruebas";
import { activarVistaVacia } from "../vista-vacia";
import { esPreciso, instalarRueda } from "./rueda";

afterEach(() => fijarReloj(null));

function ventanaFalsa() {
  let fn: ((ev: WheelEvent) => void) | null = null;
  const destino = {
    addEventListener: (_t: string, f: (ev: WheelEvent) => void) => { fn = f; },
    removeEventListener: () => { fn = null; },
  } as unknown as Window;
  const soltar = (dx: number, dy: number, t: number, deltaMode = 0) => {
    const marcas = { prevenido: false, detenido: false };
    fn?.({ deltaX: dx, deltaY: dy, deltaMode, timeStamp: t, preventDefault: () => (marcas.prevenido = true), stopPropagation: () => (marcas.detenido = true) } as unknown as WheelEvent);
    return marcas;
  };
  return { destino, soltar, instalado: () => fn !== null };
}

async function conRueda(activa = true) {
  const app = await appDePrueba();
  activarVistaVacia(app);
  const w = ventanaFalsa();
  const quitar = instalarRueda(app, w.destino, { ventanaActiva: () => activa });
  return { app, w, quitar };
}

describe("instalarRueda", () => {
  test("Semana: un gesto horizontal avanza un día, sin animación, y se consume (A-4.5, A-4.8, A-4.10)", async () => {
    const { app, w } = await conRueda();
    const emisiones: (number | null)[] = [];
    app.estado.suscribir((c) => emisiones.push(c.animacion));
    const f0 = app.estado.focusDate.getTime();
    for (let i = 0; i < 4; i++) expect(w.soltar(30, 0, i * 20).prevenido).toBe(true);
    expect(app.estado.focusDate.getTime()).toBe(f0);
    const ultima = w.soltar(30, 0, 100);
    expect(ultima).toEqual({ prevenido: true, detenido: true });
    expect(app.estado.focusDate.getTime() - f0).toBe(86400000);
    expect(app.estado.mode).toBe("week");
    expect(emisiones).toEqual([null]);
  });

  test("lo vertical pasa intacto (A-4.2)", async () => {
    const { app, w } = await conRueda();
    const f0 = app.estado.focusDate.getTime();
    expect(w.soltar(2, 120, 0)).toEqual({ prevenido: false, detenido: false });
    expect(app.estado.focusDate.getTime()).toBe(f0);
  });

  test("Mes: un gesto = un mes, avanza con dx positivo (A-4.9)", async () => {
    const { app, w } = await conRueda();
    app.estado.setMode("month");
    const f0 = app.estado.focusDate;
    w.soltar(100, 0, 0);
    expect(app.estado.focusDate.getTime()).toBe(app.fechas.addMonths(f0, 1).getTime());
    w.soltar(100, 0, 50);
    expect(app.estado.focusDate.getTime()).toBe(app.fechas.addMonths(f0, 1).getTime());
    w.soltar(-100, 0, 600);
    expect(app.estado.focusDate.getTime()).toBe(f0.getTime());
  });

  test("Tareas y Flujo: el gesto pasa a la vista (A-4.3)", async () => {
    const { app, w } = await conRueda();
    app.estado.setMode("tasks");
    expect(w.soltar(300, 0, 0).prevenido).toBe(false);
    app.estado.setMode("kanban");
    expect(w.soltar(300, 0, 500).prevenido).toBe(false);
  });

  test("editando algo (borrador) o con la ventana inactiva no navega ni se consume (A-4.1)", async () => {
    const { app, w } = await conRueda();
    const f0 = app.estado.focusDate.getTime();
    app.estado.poner({ draft: nuevoDraftEvent({ start: new Date(0), end: new Date(3600000), calendarId: "c" }) });
    expect(w.soltar(500, 0, 0).prevenido).toBe(false);
    app.estado.poner({ draft: null });
    expect(app.estado.focusDate.getTime()).toBe(f0);
    const inactiva = await conRueda(false);
    expect(inactiva.w.soltar(500, 0, 0).prevenido).toBe(false);
  });

  test("quitar el listener lo desregistra", async () => {
    const { w, quitar } = await conRueda();
    expect(w.instalado()).toBe(true);
    quitar();
    expect(w.instalado()).toBe(false);
  });
});

describe("esPreciso", () => {
  test("trackpad = deltas chicos en píxeles; rueda = notches de 100 o por líneas", () => {
    expect(esPreciso({ deltaMode: 0, deltaX: 12, deltaY: 1 })).toBe(true);
    expect(esPreciso({ deltaMode: 0, deltaX: 100, deltaY: 0 })).toBe(false);
    expect(esPreciso({ deltaMode: 1, deltaX: 3, deltaY: 0 })).toBe(false);
  });
});
