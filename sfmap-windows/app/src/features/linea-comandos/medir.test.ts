import { describe, expect, test } from "vitest";
import type { Banco } from "../cronometro";
import { ejecutarMedir } from "./medir";

function bancoFalso(cerrados: string[]): Banco & { cerrar(): void } {
  let t = 0;
  return {
    nombre: "Prueba",
    elementos: [
      { id: "a", tipo: "shape" },
      { id: "b", tipo: "shape" },
      { id: "c1", tipo: "connector", desdeId: "a", hastaId: "b" },
    ],
    reloj: () => (t += 1),
    pintar: () => undefined,
    pintarVacio: () => undefined,
    conAjuste: (_a, f) => f(),
    imantar: () => undefined,
    rerutear: () => undefined,
    reruteaTodo: () => undefined,
    fijarZoom: () => undefined,
    cerrar: () => { cerrados.push("cerrado"); },
  };
}

describe("--medir (D-1.8): lo que imprime y como sale", () => {
  test("imprime las lineas MEDIR en el orden del original, sale 0 y cierra el banco", async () => {
    const cerrados: string[] = [];
    const salidas: { codigo: number; lineas: string[] }[] = [];
    await ejecutarMedir({ id: "p1" }, {
      cargar: async () => bancoFalso(cerrados),
      salir: async (codigo, lineas) => { salidas.push({ codigo, lineas }); },
    });
    expect(salidas).toHaveLength(1);
    const { codigo, lineas } = salidas[0];
    expect(codigo).toBe(0);
    expect(lineas.every((l) => l.startsWith("MEDIR"))).toBe(true);
    expect(lineas[0]).toBe("MEDIR página 'Prueba' · 3 elementos (1 conectores)");
    expect(lineas.some((l) => l.startsWith("MEDIR zoom fijado"))).toBe(false);
    expect(lineas[lineas.length - 1]).toMatch(/^MEDIR fotograma de arrastre ≈ /);
    expect(cerrados).toEqual(["cerrado"]);
  });

  test("--zoom agrega la linea del zoom fijado", async () => {
    const salidas: string[][] = [];
    await ejecutarMedir({ id: "p1", zoom: "0.5" }, {
      cargar: async () => bancoFalso([]),
      salir: async (_c, lineas) => { salidas.push(lineas); },
    });
    expect(salidas[0][1]).toBe("MEDIR zoom fijado en 0.50 (cámara centrada en el encuadre)");
  });

  test("un id que no existe imprime MEDIR_ERROR con el id y no mide nada", async () => {
    const salidas: { codigo: number; lineas: string[] }[] = [];
    await ejecutarMedir({ id: "no-existe-123" }, {
      cargar: async (id) => { throw new Error(`No existe el lienzo ${id}`); },
      salir: async (codigo, lineas) => { salidas.push({ codigo, lineas }); },
    });
    expect(salidas[0].lineas).toEqual(["MEDIR_ERROR Error: No existe el lienzo no-existe-123"]);
  });
});
