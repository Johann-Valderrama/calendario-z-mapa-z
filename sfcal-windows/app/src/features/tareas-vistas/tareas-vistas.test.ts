import { afterEach, describe, expect, it } from "vitest";
import { fijarReloj } from "../app";
import { appDePrueba } from "../app/pruebas";
import { activarTodoist } from "../todoist";
import { activarTareasVistas, tareasConFecha } from "./index";

afterEach(() => fijarReloj(null));

describe("activarTareasVistas", () => {
  it("sin el estado de Todoist no registra fuente: las vistas no muestran tareas", async () => {
    const app = await appDePrueba();
    const quitar = activarTareasVistas(app);
    expect(app.ranuras.tareas).toBeNull();
    expect(app.ranuras.tareasDelDia(new Date())).toEqual({ conHora: [], sinHora: [] });
    expect(() => quitar()).not.toThrow();
  });

  it("con Todoist activado registra la fuente de la ranura y devuelve la función que la quita", async () => {
    const app = await appDePrueba();
    activarTodoist(app);
    const quitar = activarTareasVistas(app);
    const f = app.ranuras.tareas;
    expect(f).not.toBeNull();
    expect(typeof f?.pintarBloque).toBe("function");
    expect(typeof f?.pintarPastilla).toBe("function");
    expect(app.ranuras.errorTareas()).toBeNull();
    expect(app.ranuras.tareasDelDia(new Date())).toEqual({ conHora: [], sinHora: [] });
    quitar();
    expect(app.ranuras.tareas).toBeNull();
  });

  it("avisa a quien escucha la ranura al registrarse y al quitarse", async () => {
    const app = await appDePrueba();
    activarTodoist(app);
    let avisos = 0;
    app.ranuras.suscribirTareas(() => avisos++);
    const quitar = activarTareasVistas(app);
    quitar();
    expect(avisos).toBe(2);
  });
});

describe("tareasConFecha (vista Año)", () => {
  it("sin Todoist activado no hay tareas", async () => {
    const app = await appDePrueba();
    expect(tareasConFecha(app, new Date())).toEqual({ conHora: [], sinHora: [] });
  });

  it("con Todoist activado y Tareas apagado responde lo que tenga (con datos reales: e2e-3e)", async () => {
    const app = await appDePrueba();
    activarTodoist(app);
    await app.preferencias.cambiar({ todoistVisible: false });
    expect(tareasConFecha(app, new Date())).toEqual({ conHora: [], sinHora: [] });
  });
});
