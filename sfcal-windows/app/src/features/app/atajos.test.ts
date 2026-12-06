import { afterEach, describe, expect, test } from "vitest";
import { activarVistaVacia } from "../vista-vacia";
import { casa, parsearCombo, RegistroAtajos, type EntradaTecla } from "./atajos";
import { fijarReloj } from "./reloj";
import { appDePrueba } from "./pruebas";

afterEach(() => fijarReloj(null));

function tecla(key: string, o: Partial<EntradaTecla> = {}): EntradaTecla {
  const code = /^[a-z]$/i.test(key) ? `Key${key.toUpperCase()}` : /^[0-9]$/.test(key) ? `Digit${key}` : key;
  return { tecla: key, codigo: code, ctrl: false, shift: false, alt: false, meta: false, repetida: false, enCampo: false, ...o };
}

async function appConVistas() {
  const app = await appDePrueba();
  activarVistaVacia(app);
  return app;
}

describe("teclas de modo y regla de la misma tecla (A-1.6, A-2.2, A-2.3)", () => {
  test("2 lleva a Mes y 2 otra vez vuelve a Semana", async () => {
    const app = await appConVistas();
    expect(app.atajos.manejar(tecla("2"))).toBe(true);
    expect(app.estado.mode).toBe("month");
    expect(app.atajos.manejar(tecla("2"))).toBe(true);
    expect(app.estado.mode).toBe("week");
  });

  test("Y y K con mayúscula bloqueada; alias D y W", async () => {
    const app = await appConVistas();
    app.atajos.manejar(tecla("Y"));
    expect(app.estado.mode).toBe("tasks");
    app.atajos.manejar(tecla("k"));
    expect(app.estado.mode).toBe("kanban");
    app.atajos.manejar(tecla("k"));
    expect(app.estado.mode).toBe("tasks");
    app.atajos.manejar(tecla("d"));
    expect(app.estado.mode).toBe("day");
    app.atajos.manejar(tecla("5"));
    expect(app.estado.mode).toBe("tasks");
    app.atajos.manejar(tecla("w"));
    expect(app.estado.mode).toBe("week");
  });

  test("la tecla del modo recién abierto se consume aunque no cambie nada (A-1.7, A-2.14)", async () => {
    const app = await appConVistas();
    expect(app.atajos.manejar(tecla("3"))).toBe(true);
    expect(app.estado.mode).toBe("week");
  });

  test("con Shift, Ctrl, Alt o Meta, o dentro de un campo, no se atiende (A-2.1, A-2.5)", async () => {
    const app = await appConVistas();
    for (const o of [{ shift: true }, { ctrl: true }, { alt: true }, { meta: true }, { enCampo: true }]) {
      expect(app.atajos.manejar(tecla("2", o))).toBe(false);
    }
    expect(app.estado.mode).toBe("week");
  });

  test("teclado numérico: key '2' con code Numpad2", async () => {
    const app = await appConVistas();
    app.atajos.manejar(tecla("2", { codigo: "Numpad2" }));
    expect(app.estado.mode).toBe("month");
  });

  test("quitar la vista quita su tecla; la vista real reemplaza a la de relleno", async () => {
    const app = await appConVistas();
    const montadas: string[] = [];
    const quitar = app.vistas.registrar({ id: "month", tecla: "2", titulo: "Mes", montar: () => void montadas.push("real") });
    expect(app.vistas.vista("month")?.montar).not.toBe(undefined);
    app.vistas.vista("month")?.montar({} as HTMLElement, app);
    expect(montadas).toEqual(["real"]);
    quitar();
    expect(app.vistas.vista("month")?.titulo).toBe("Mes");
    expect(app.vistas.todas().map((v) => v.id)).toEqual(["year", "month", "week", "fourDay", "day", "agenda", "tasks", "kanban"]);
  });

  test("sin vista registrada la tecla pasa al sistema", async () => {
    const app = await appDePrueba();
    expect(app.atajos.manejar(tecla("2"))).toBe(false);
    expect(app.estado.mode).toBe("week");
  });
});

describe("combos con Ctrl (⌘ del original)", () => {
  test("parseo", () => {
    expect(parsearCombo("Ctrl++")).toEqual({ ctrl: true, shift: false, alt: false, tecla: "+" });
    expect(parsearCombo("Ctrl+Shift+T")).toEqual({ ctrl: true, shift: true, alt: false, tecla: "t" });
    expect(parsearCombo("Esc").tecla).toBe("escape");
  });

  test("Ctrl+Shift+T, Ctrl+N y Ctrl++ con Shift de la distribución US", () => {
    expect(casa(parsearCombo("Ctrl+Shift+T"), tecla("T", { ctrl: true, shift: true }), false)).toBe(true);
    expect(casa(parsearCombo("Ctrl+Shift+T"), tecla("t", { ctrl: true }), false)).toBe(false);
    expect(casa(parsearCombo("Ctrl+N"), tecla("n", { ctrl: true }), false)).toBe(true);
    expect(casa(parsearCombo("Ctrl+N"), tecla("n"), false)).toBe(false);
    expect(casa(parsearCombo("Ctrl++"), tecla("+", { ctrl: true, shift: true, codigo: "Equal" }), false)).toBe(true);
    expect(casa(parsearCombo("Ctrl+="), tecla("=", { ctrl: true, codigo: "Equal" }), false)).toBe(true);
    expect(casa(parsearCombo("Ctrl+N"), tecla("ñ", { ctrl: true, codigo: "KeyN" }), true)).toBe(true);
  });

  test("el registrado después se prueba primero; devolver false deja pasar", () => {
    const r = new RegistroAtajos();
    const orden: string[] = [];
    r.registrar({ id: "a", combo: "Escape", accion: () => void orden.push("a") });
    const quitarB = r.registrar({ id: "b", combo: "Escape", accion: () => (orden.push("b"), false) });
    expect(r.manejar(tecla("Escape"))).toBe(true);
    expect(orden).toEqual(["b", "a"]);
    quitarB();
    expect(r.ids()).toEqual(["a"]);
  });

  test("enCampos y cuando", () => {
    const r = new RegistroAtajos();
    let activo = false;
    r.registrar({ id: "enter", combo: "Enter", enCampos: true, cuando: () => activo, accion: () => {} });
    expect(r.manejar(tecla("Enter", { enCampo: true }))).toBe(false);
    activo = true;
    expect(r.manejar(tecla("Enter", { enCampo: true }))).toBe(true);
  });
});
