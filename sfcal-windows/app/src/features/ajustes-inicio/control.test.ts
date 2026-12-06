import { describe, expect, it } from "vitest";
import type { AlmacenInicio, InfoInicio } from "./almacen";
import { ControlInicio } from "./control";

function falso(inicial: InfoInicio, o: { falloFijar?: boolean; falloEstado?: boolean } = {}) {
  let sistema = inicial.activo;
  const llamadas: string[] = [];
  const almacen: AlmacenInicio = {
    estado: async () => {
      llamadas.push("estado");
      if (o.falloEstado) throw new Error("sin ipc");
      return { ...inicial, activo: sistema };
    },
    fijar: async (activo) => {
      llamadas.push(`fijar:${activo}`);
      if (o.falloFijar) throw new Error("El registro no deja escribir");
      sistema = activo;
      return sistema;
    },
    visto: async () => void llamadas.push("visto"),
    salir: async () => void llamadas.push("salir"),
  };
  return { almacen, llamadas };
}

const INSTALADA: InfoInicio = { disponible: true, activo: true, primeraVez: true };

describe("ControlInicio", () => {
  it("carga el estado real del sistema", async () => {
    const { almacen } = falso(INSTALADA);
    const c = new ControlInicio(almacen);
    expect(c.info.disponible).toBe(false);
    await c.cargar();
    expect(c.info).toEqual(INSTALADA);
  });

  it("alternar apaga y enciende, y pinta lo que quedó de verdad", async () => {
    const { almacen, llamadas } = falso(INSTALADA);
    const c = new ControlInicio(almacen);
    await c.cargar();
    await c.alternar();
    expect(c.info.activo).toBe(false);
    await c.alternar();
    expect(c.info.activo).toBe(true);
    expect(llamadas.filter((l) => l.startsWith("fijar"))).toEqual(["fijar:false", "fijar:true"]);
  });

  it("sin arranque disponible (exe suelto) no escribe nada", async () => {
    const { almacen, llamadas } = falso({ disponible: false, activo: false, primeraVez: false });
    const c = new ControlInicio(almacen);
    await c.cargar();
    await c.alternar();
    expect(llamadas).toEqual(["estado"]);
    expect(c.info.activo).toBe(false);
  });

  it("un fallo al escribir deja el interruptor como estaba y muestra el mensaje", async () => {
    const { almacen } = falso(INSTALADA, { falloFijar: true });
    const c = new ControlInicio(almacen);
    await c.cargar();
    await c.alternar();
    expect(c.info.activo).toBe(true);
    expect(c.error).toContain("registro");
    expect(c.ocupado).toBe(false);
  });

  it("si no se puede leer el estado queda bloqueado y apagado", async () => {
    const { almacen } = falso(INSTALADA, { falloEstado: true });
    const c = new ControlInicio(almacen);
    await c.cargar();
    expect(c.info).toEqual({ disponible: false, activo: false, primeraVez: false });
  });

  it("una pulsación mientras escribe se ignora", async () => {
    const { almacen, llamadas } = falso(INSTALADA);
    const c = new ControlInicio(almacen);
    await c.cargar();
    await Promise.all([c.alternar(), c.alternar()]);
    expect(llamadas.filter((l) => l.startsWith("fijar"))).toEqual(["fijar:false"]);
  });

  it("marcar visto avisa una sola vez", async () => {
    const { almacen, llamadas } = falso(INSTALADA);
    const c = new ControlInicio(almacen);
    await c.cargar();
    await c.marcarVisto();
    await c.marcarVisto();
    expect(llamadas.filter((l) => l === "visto")).toHaveLength(1);
    expect(c.info.primeraVez).toBe(false);
  });

  it("avisa a quien se suscribe en cada cambio", async () => {
    const { almacen } = falso(INSTALADA);
    const c = new ControlInicio(almacen);
    let n = 0;
    const baja = c.suscribir(() => n++);
    await c.cargar();
    await c.alternar();
    expect(n).toBeGreaterThanOrEqual(3);
    baja();
    const antes = n;
    await c.alternar();
    expect(n).toBe(antes);
  });
});
