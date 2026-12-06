import { afterEach, describe, expect, test } from "vitest";
import { forzarPlataforma, RegistroAtajos } from "../app";
import { appDePrueba } from "../app/pruebas";
import { crearPuente, VENTANA_DOBLE_MS } from "./menu";

afterEach(() => forzarPlataforma(null));

async function conContador(opciones: { enCampos?: boolean; cuando?: () => boolean } = {}) {
  const app = await appDePrueba();
  let n = 0;
  app.atajos.registrar({ id: "prueba:x", combo: "Ctrl+Shift+Y", accion: () => void n++, ...opciones });
  let t = 1000;
  const puente = crearPuente(app, { reloj: () => t, enCampo: () => false });
  return { app, puente, cuenta: () => n, avanzar: (ms: number) => (t += ms) };
}

describe("RegistroAtajos.ejecutar", () => {
  test("ejecuta por id, el registrado después primero, y false pasa al anterior", () => {
    const r = new RegistroAtajos();
    const log: string[] = [];
    r.registrar({ id: "a", combo: "x", accion: () => void log.push("viejo") });
    r.registrar({ id: "a", combo: "y", accion: () => (log.push("nuevo"), false) });
    expect(r.ejecutar("a")).toBe(true);
    expect(log).toEqual(["nuevo", "viejo"]);
    expect(r.ejecutar("no-existe")).toBe(false);
  });

  test("respeta cuando() y enCampos como una pulsación", () => {
    const r = new RegistroAtajos();
    let ok = false;
    let n = 0;
    r.registrar({ id: "b", combo: "x", cuando: () => ok, accion: () => void n++ });
    expect(r.ejecutar("b")).toBe(false);
    ok = true;
    expect(r.ejecutar("b")).toBe(true);
    expect(r.ejecutar("b", true)).toBe(false);
    expect(n).toBe(1);
  });
});

describe("puente menú/teclado (sin doble disparo)", () => {
  test("el menú solo ejecuta una vez", async () => {
    const { puente, cuenta } = await conContador();
    expect(puente.alMenu("prueba:x")).toBe(true);
    expect(cuenta()).toBe(1);
  });

  test("tecla ya atendida por la página y luego el ítem: el ítem se descarta", async () => {
    const { puente, cuenta, avanzar } = await conContador();
    expect(puente.alTecla(true)).toBe(false);
    avanzar(20);
    expect(puente.alMenu("prueba:x")).toBe(false);
    expect(cuenta()).toBe(0);
  });

  test("ítem primero y luego la tecla: la tecla se descarta", async () => {
    const { puente, cuenta, avanzar } = await conContador();
    puente.alMenu("prueba:x");
    avanzar(20);
    expect(puente.alTecla(true)).toBe(true);
    expect(cuenta()).toBe(1);
  });

  test("pasada la ventana, una señal nueva vale otra vez; una tecla sin ⌘ nunca se descarta", async () => {
    const { puente, cuenta, avanzar } = await conContador();
    puente.alMenu("prueba:x");
    avanzar(VENTANA_DOBLE_MS + 1);
    expect(puente.alTecla(true)).toBe(false);
    avanzar(VENTANA_DOBLE_MS + 1);
    puente.alMenu("prueba:x");
    expect(puente.alTecla(false)).toBe(false);
    expect(cuenta()).toBe(2);
  });
});
