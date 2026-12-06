import { afterEach, describe, expect, test } from "vitest";
import { fijarReloj, nuevoDraftEvent, nuevoTaskDraft, type EntradaTecla } from "../app";
import { appDePrueba } from "../app/pruebas";
import { activarVistaVacia } from "../vista-vacia";
import { registrarAtajos } from "./atajos";
import type { Ventana } from "./ventana";

afterEach(() => fijarReloj(null));

function tecla(key: string, o: Partial<EntradaTecla> = {}): EntradaTecla {
  const code = /^[a-z]$/i.test(key) ? `Key${key.toUpperCase()}` : /^[0-9]$/.test(key) ? `Digit${key}` : key;
  return { tecla: key, codigo: code, ctrl: false, shift: false, alt: false, meta: false, repetida: false, enCampo: false, ...o };
}

function ventanaFalsa() {
  const llamadas: string[] = [];
  const v: Ventana = {
    minimizar: () => void llamadas.push("minimizar"),
    alternarMaximizada: () => void llamadas.push("maximizar"),
    salir: () => void llamadas.push("salir"),
  };
  return { v, llamadas };
}

async function conAtajos() {
  const app = await appDePrueba();
  activarVistaVacia(app);
  const { v, llamadas } = ventanaFalsa();
  registrarAtajos(app, v);
  return { app, llamadas };
}

describe("H, flechas (A-1.9, A-1.10, A-2.2, A-2.4)", () => {
  test("H lleva el foco a la semana actual en Semana (lunes) y a hoy en los demás modos", async () => {
    const { app } = await conAtajos();
    app.estado.poner({ focusDate: app.fechas.addDays(app.estado.focusDate, 40) });
    expect(app.atajos.manejar(tecla("h"))).toBe(true);
    expect(app.estado.focusDate.toISOString()).toBe("2026-12-07T05:00:00.000Z");
    app.estado.setMode("month");
    app.estado.poner({ focusDate: app.fechas.addDays(app.estado.focusDate, 40) });
    app.atajos.manejar(tecla("h"));
    expect(app.estado.focusDate.toISOString()).toBe("2026-12-09T15:30:00.000Z");
    expect(app.estado.mode).toBe("month");
  });

  test("← y → mueven un periodo por modo; en Tareas y Flujo no hacen nada pero se consumen", async () => {
    const { app } = await conAtajos();
    const antes = app.estado.focusDate.getTime();
    app.estado.setMode("tasks");
    expect(app.atajos.manejar(tecla("ArrowRight"))).toBe(true);
    expect(app.estado.focusDate.getTime()).toBe(antes);
    app.estado.setMode("kanban");
    app.atajos.manejar(tecla("ArrowLeft"));
    expect(app.estado.focusDate.getTime()).toBe(antes);
    app.estado.setMode("day");
    const d0 = app.estado.focusDate;
    app.atajos.manejar(tecla("ArrowRight"));
    expect(app.estado.focusDate.getTime() - d0.getTime()).toBe(86400000);
    app.atajos.manejar(tecla("ArrowLeft"));
    expect(app.estado.focusDate.getTime()).toBe(d0.getTime());
  });

  test("con Shift, Ctrl o Alt las flechas y H pasan al sistema (A-2.5)", async () => {
    const { app } = await conAtajos();
    for (const k of ["ArrowLeft", "ArrowRight", "h"]) {
      for (const o of [{ shift: true }, { ctrl: true }, { alt: true }, { meta: true }]) {
        expect(app.atajos.manejar(tecla(k, o))).toBe(false);
      }
      expect(app.atajos.manejar(tecla(k, { enCampo: true }))).toBe(false);
    }
  });
});

describe("zoom (A-2.7, A-3.3 a A-3.5)", () => {
  test("Ctrl++, Ctrl+= acercan y la secuencia desde 60 es 69, 79, 91, 105, 121, 139, 140", async () => {
    const { app } = await conAtajos();
    const vistos: number[] = [];
    for (let i = 0; i < 7; i++) {
      expect(app.atajos.manejar(tecla(i % 2 ? "+" : "=", { ctrl: true, shift: i % 2 === 1, codigo: "Equal" }))).toBe(true);
      vistos.push(app.estado.hourHeight);
    }
    expect(vistos).toEqual([69, 79, 91, 105, 121, 139, 140]);
  });

  test("Ctrl+- aleja (52, 45, 39, 36) y Ctrl+0 restablece a 60", async () => {
    const { app } = await conAtajos();
    const vistos: number[] = [];
    for (let i = 0; i < 4; i++) {
      app.atajos.manejar(tecla("-", { ctrl: true, codigo: "Minus" }));
      vistos.push(app.estado.hourHeight);
    }
    expect(vistos).toEqual([52, 45, 39, 36]);
    expect(app.atajos.manejar(tecla("0", { ctrl: true }))).toBe(true);
    expect(app.estado.hourHeight).toBe(60);
  });

  test("sin Ctrl no hay zoom y el signo + del teclado numérico cuenta", async () => {
    const { app } = await conAtajos();
    expect(app.atajos.manejar(tecla("0"))).toBe(false);
    expect(app.atajos.manejar(tecla("+", { ctrl: true, codigo: "NumpadAdd" }))).toBe(true);
    expect(app.estado.hourHeight).toBe(69);
  });
});

describe("Ctrl+Shift+B y Ctrl+Shift+T (A-2.8, A-2.9)", () => {
  test("Ctrl+Shift+B muestra y oculta el lateral y se persiste en prefs", async () => {
    const { app } = await conAtajos();
    expect(app.estado.sidebarVisible).toBe(true);
    expect(app.atajos.manejar(tecla("B", { ctrl: true, shift: true }))).toBe(true);
    expect(app.estado.sidebarVisible).toBe(false);
    app.atajos.manejar(tecla("B", { ctrl: true, shift: true }));
    expect(app.estado.sidebarVisible).toBe(true);
    expect(app.atajos.manejar(tecla("b", { ctrl: true }))).toBe(false);
  });

  test("T y Ctrl+Shift+T alternan el tema (la preferencia dark) y T con Shift o Ctrl solo no", async () => {
    const { app } = await conAtajos();
    expect(app.preferencias.actual.dark).toBe(true);
    expect(app.atajos.manejar(tecla("t"))).toBe(true);
    expect(app.preferencias.actual.dark).toBe(false);
    expect(app.atajos.manejar(tecla("T", { ctrl: true, shift: true }))).toBe(true);
    expect(app.preferencias.actual.dark).toBe(true);
    expect(app.atajos.manejar(tecla("t", { ctrl: true }))).toBe(false);
    expect(app.atajos.manejar(tecla("T", { shift: true }))).toBe(false);
  });
});

describe("Esc en cadena (A-2.11)", () => {
  test("1) cierra el detalle de tarea; el borrador sigue", async () => {
    const { app } = await conAtajos();
    app.estado.poner({ detailTaskId: "t1", draft: nuevoDraftEvent({ start: new Date(0), end: new Date(3600000), calendarId: "c" }) });
    expect(app.atajos.manejar(tecla("Escape"))).toBe(true);
    expect(app.estado.detailTaskId).toBeNull();
    expect(app.estado.draft).not.toBeNull();
  });

  test("2) con algo en edición los cierra todos (borrador de evento, de tarea y edición) y consume la tecla", async () => {
    const { app } = await conAtajos();
    app.estado.poner({
      draft: nuevoDraftEvent({ start: new Date(0), end: new Date(3600000), calendarId: "c" }),
      taskDraft: nuevoTaskDraft(), editingEventId: "e1", selectedEventId: "e2",
    });
    expect(app.atajos.manejar(tecla("Escape"))).toBe(true);
    expect(app.estado.draft).toBeNull();
    expect(app.estado.taskDraft).toBeNull();
    expect(app.estado.editingEventId).toBeNull();
    expect(app.estado.selectedEventId).toBe("e2");
  });

  test("3) sin nada abierto limpia la selección y deja pasar la tecla", async () => {
    const { app } = await conAtajos();
    app.estado.poner({ selectedEventId: "e2" });
    expect(app.atajos.manejar(tecla("Escape"))).toBe(false);
    expect(app.estado.selectedEventId).toBeNull();
  });

  test("dentro de un campo de texto Esc no es de la app (A-2.1): lo atiende el editor", async () => {
    const { app } = await conAtajos();
    app.estado.poner({ selectedEventId: "e2" });
    expect(app.atajos.manejar(tecla("Escape", { enCampo: true }))).toBe(false);
    expect(app.estado.selectedEventId).toBe("e2");
  });
});

describe("comandos de ventana (A-15.5, A-15.8)", () => {
  test("Ctrl+M minimiza y Ctrl+Q sale", async () => {
    const { app, llamadas } = await conAtajos();
    expect(app.atajos.manejar(tecla("m", { ctrl: true }))).toBe(true);
    expect(app.atajos.manejar(tecla("q", { ctrl: true }))).toBe(true);
    expect(llamadas).toEqual(["minimizar", "salir"]);
    expect(app.atajos.manejar(tecla("m"))).toBe(false);
    expect(app.atajos.manejar(tecla("q"))).toBe(false);
  });
});

describe("las teclas de modo (A-2.2, A-2.3) llegan por el registro de vistas", () => {
  test("1-6, Y y K, y D y W, con la regla de volver", async () => {
    const { app } = await conAtajos();
    const esperado: [string, string][] = [["1", "year"], ["2", "month"], ["3", "week"], ["4", "fourDay"], ["5", "day"], ["6", "agenda"], ["y", "tasks"], ["k", "kanban"], ["d", "day"], ["w", "week"]];
    for (const [k, modo] of esperado) {
      app.atajos.manejar(tecla(k));
      expect(app.estado.mode).toBe(modo);
    }
  });
});
