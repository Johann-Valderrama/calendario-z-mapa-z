import { describe, expect, it } from "vitest";
import type { App } from "../app";
import { activarPeticionVista, aplicarVista, type PuertasPeticion } from ".";

function appFalsa(mode = "month") {
  const llamadas: string[] = [];
  const estado = { mode, setMode(m: string) { llamadas.push(m); estado.mode = m; } };
  return { app: { estado } as unknown as App, llamadas };
}

const esperar = () => new Promise((r) => setTimeout(r, 0));

describe("peticion de vista de Mapa Z (contrato §5.3)", () => {
  it("una vista de Calendario Z se aplica; monkMode, desconocida o nada no", () => {
    const { app, llamadas } = appFalsa();
    expect(aplicarVista(app, "fourDay")).toBe(true);
    expect(aplicarVista(app, "monkMode")).toBe(false);
    expect(aplicarVista(app, "radar")).toBe(false);
    expect(aplicarVista(app, null)).toBe(false);
    expect(llamadas).toEqual(["fourDay"]);
  });
  it("pedir la vista en la que ya esta no la saca de ahi (A-1.6)", () => {
    const { app, llamadas } = appFalsa("week");
    expect(aplicarVista(app, "week")).toBe(true);
    expect(llamadas).toEqual([]);
  });
  it("consume al arrancar y cada vez que la ventana vuelve al frente", async () => {
    const { app, llamadas } = appFalsa();
    const cola = ["day", null, "tasks"];
    let alFrente = () => {};
    let quitado = false;
    const p: PuertasPeticion = {
      consumir: async () => cola.shift() ?? null,
      alVolverAlFrente: async (cb) => { alFrente = cb; return () => { quitado = true; }; },
    };
    const apagar = activarPeticionVista(app, p);
    await esperar();
    expect(llamadas).toEqual(["day"]);
    alFrente(); await esperar();
    alFrente(); await esperar();
    expect(llamadas).toEqual(["day", "tasks"]);
    apagar();
    expect(quitado).toBe(true);
  });
  it("si el puente falla, la app sigue como estaba", async () => {
    const { app, llamadas } = appFalsa();
    activarPeticionVista(app, { consumir: async () => { throw new Error("x"); }, alVolverAlFrente: async () => () => {} });
    await esperar();
    expect(llamadas).toEqual([]);
  });
});
