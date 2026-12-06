import { afterEach, describe, expect, test } from "vitest";
import { fijarReloj, type EntradaTecla } from "../app";
import { appDePrueba } from "../app/pruebas";
import { activarBorrar } from "./index";

afterEach(() => fijarReloj(null));

const tecla = (key: string, o: Partial<EntradaTecla> = {}): EntradaTecla => ({
  tecla: key, codigo: key, ctrl: false, shift: false, alt: false, meta: false, repetida: false, enCampo: false, ...o,
});

async function conBorrar() {
  const app = await appDePrueba();
  activarBorrar(app);
  const borrados: string[] = [];
  app.ponerEscrituras({
    crearEvento: async () => {}, moverEvento: async () => {}, actualizarEvento: async () => {},
    borrarEvento: async (e) => { borrados.push(e.id); },
  });
  const evento = Object.values(app.tienda.eventsByCalendar).flat()[0]!;
  return { app, borrados, evento };
}

describe("Retroceso (A-2.10, B-6.2)", () => {
  test("con un evento seleccionado lo borra sin confirmar, limpia la selección y consume la tecla", async () => {
    const { app, borrados, evento } = await conBorrar();
    app.estado.poner({ selectedEventId: evento.id });
    expect(app.atajos.manejar(tecla("Backspace"))).toBe(true);
    expect(borrados).toEqual([evento.id]);
    expect(app.estado.selectedEventId).toBeNull();
  });

  test("sin evento seleccionado la tecla pasa de largo", async () => {
    const { app, borrados } = await conBorrar();
    expect(app.atajos.manejar(tecla("Backspace"))).toBe(false);
    expect(borrados).toEqual([]);
  });

  test("con una selección que ya no existe en la tienda pasa de largo y no limpia la selección", async () => {
    const { app, borrados } = await conBorrar();
    app.estado.poner({ selectedEventId: "no-existe" });
    expect(app.atajos.manejar(tecla("Backspace"))).toBe(false);
    expect(borrados).toEqual([]);
    expect(app.estado.selectedEventId).toBe("no-existe");
  });

  test("Supr (Delete) no borra: solo se reconoce Retroceso (duda 10)", async () => {
    const { app, borrados, evento } = await conBorrar();
    app.estado.poner({ selectedEventId: evento.id });
    expect(app.atajos.manejar(tecla("Delete"))).toBe(false);
    expect(borrados).toEqual([]);
    expect(app.estado.selectedEventId).toBe(evento.id);
  });

  test("con el foco en un campo de texto no se atiende (A-2.1)", async () => {
    const { app, borrados, evento } = await conBorrar();
    app.estado.poner({ selectedEventId: evento.id });
    expect(app.atajos.manejar(tecla("Backspace", { enCampo: true }))).toBe(false);
    expect(borrados).toEqual([]);
  });

  test("con un modificador no se atiende (modificadores exactos, A-2.5)", async () => {
    const { app, borrados, evento } = await conBorrar();
    app.estado.poner({ selectedEventId: evento.id });
    expect(app.atajos.manejar(tecla("Backspace", { shift: true }))).toBe(false);
    expect(app.atajos.manejar(tecla("Backspace", { ctrl: true }))).toBe(false);
    expect(borrados).toEqual([]);
  });
});
