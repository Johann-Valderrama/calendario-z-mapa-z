import { afterEach, describe, expect, it } from "vitest";
import type { Elemento } from "../../modelo";
import { conCentroEn, elegir, elegirTodos } from "./hittest";
import { registrarPintor } from "./registro";

const fig = (id: string, x: number, y: number, w: number, h: number, z: number, extra: Partial<Elemento> = {}): Elemento =>
  ({ id, type: "shape", shape: "rect", x, y, width: w, height: h, zIndex: z, rotation: 0, ...extra });
const ids = (r: Elemento | null) => (r ? r.id : null);

let quitar: (() => void) | null = null;
afterEach(() => { quitar?.(); quitar = null; });

describe("hit-test por forma, giro y zIndex (A-7.38)", () => {
  it("elemento girado 90 grados se agarra donde se VE, no donde estaba su caja", () => {
    const barra = fig("barra", 0, 0, 200, 40, 1, { rotation: Math.PI / 2 });
    expect(ids(elegir([barra], { x: 100, y: -60 }, 1))).toBe("barra");
    expect(ids(elegir([barra], { x: 10, y: 20 }, 1))).toBeNull();
    expect(ids(elegir([barra], { x: 100, y: 110 }, 1))).toBe("barra");
  });

  it("superpuestos: gana el de mayor zIndex sin importar el orden del array", () => {
    const abajo = fig("abajo", 0, 0, 100, 100, 1), arriba = fig("arriba", 50, 50, 100, 100, 5);
    expect(ids(elegir([arriba, abajo], { x: 75, y: 75 }, 1))).toBe("arriba");
    expect(ids(elegir([abajo, arriba], { x: 75, y: 75 }, 1))).toBe("arriba");
    expect(ids(elegir([abajo, arriba], { x: 25, y: 25 }, 1))).toBe("abajo");
    expect(elegirTodos([abajo, arriba], { x: 75, y: 75 }, 1).map((e) => e.id)).toEqual(["arriba", "abajo"]);
  });

  it("empate de zIndex: gana el que aparece ANTES en el array (orden estable de Swift)", () => {
    const a = fig("a", 0, 0, 100, 100, 3), b = fig("b", 0, 0, 100, 100, 3);
    expect(ids(elegir([a, b], { x: 50, y: 50 }, 1))).toBe("a");
    expect(ids(elegir([b, a], { x: 50, y: 50 }, 1))).toBe("b");
  });

  it("girado y superpuesto: el de arriba girado deja ver el de abajo donde ya no esta", () => {
    const fondo = fig("fondo", 0, 0, 200, 200, 1);
    const tapa = fig("tapa", 0, 80, 200, 40, 9, { rotation: Math.PI / 2 });
    expect(ids(elegir([fondo, tapa], { x: 100, y: 10 }, 1))).toBe("tapa");
    expect(ids(elegir([fondo, tapa], { x: 20, y: 100 }, 1))).toBe("fondo");
  });

  it("la forma real manda: el hueco de una estrella y la esquina de una elipse caen al de abajo", () => {
    const fondo = fig("fondo", 0, 0, 100, 100, 1);
    const estrella = fig("estrella", 0, 0, 100, 100, 2, { shape: "star" });
    const elipse = fig("elipse", 0, 0, 100, 100, 3, { shape: "ellipse" });
    expect(ids(elegir([fondo, estrella], { x: 50, y: 50 }, 1))).toBe("estrella");
    expect(ids(elegir([fondo, estrella], { x: 10, y: 10 }, 1))).toBe("fondo");
    expect(ids(elegir([fondo, elipse], { x: 50, y: 50 }, 1))).toBe("elipse");
    expect(ids(elegir([fondo, elipse], { x: 8, y: 8 }, 1))).toBe("fondo");
  });

  it("tolerancia en px de PANTALLA: 6 px son 3 de mundo a zoom 2 y 60 a zoom 0,1", () => {
    const f = fig("f", 0, 0, 100, 100, 1);
    expect(ids(elegir([f], { x: 102.9, y: 50 }, 2))).toBe("f");
    expect(ids(elegir([f], { x: 103.5, y: 50 }, 2))).toBeNull();
    expect(ids(elegir([f], { x: 159, y: 50 }, 0.1))).toBe("f");
  });

  it("conector por su linea y tinta por su trazo, no por la caja", () => {
    const con: Elemento = { id: "c", type: "connector", x: 0, y: 0, width: 0, height: 0, zIndex: -1, points: [{ x: 0, y: 0 }, { x: 100, y: 100 }] };
    const ink: Elemento = { id: "k", type: "ink", x: 200, y: 0, width: 100, height: 100, zIndex: 1, size: 4, points: [{ x: 0, y: 0 }, { x: 100, y: 100 }] };
    expect(ids(elegir([con], { x: 52, y: 50 }, 1))).toBe("c");
    expect(ids(elegir([con], { x: 90, y: 10 }, 1))).toBeNull();
    expect(ids(elegir([ink], { x: 250, y: 50 }, 1))).toBe("k");
    expect(ids(elegir([ink], { x: 290, y: 10 }, 1))).toBeNull();
  });

  it("lo bloqueado SI se selecciona", () => {
    expect(ids(elegir([fig("l", 0, 0, 10, 10, 1, { locked: true })], { x: 5, y: 5 }, 1))).toBe("l");
  });

  it("un pintor puede dar su propia forma sin tocar el nucleo", () => {
    const t: Elemento = { id: "t", type: "table", x: 0, y: 0, width: 100, height: 100, zIndex: 1 };
    expect(ids(elegir([t], { x: 50, y: 50 }, 1))).toBe("t");
    quitar = registrarPintor("table", { pintar: () => {}, contiene: (_e, p) => p.x < 20 });
    expect(ids(elegir([t], { x: 50, y: 50 }, 1))).toBeNull();
    expect(ids(elegir([t], { x: 10, y: 50 }, 1))).toBe("t");
  });

  it("por caja: marquesina por CENTRO de la caja visual (A-7.33)", () => {
    const a = fig("a", 0, 0, 10, 10, 1), b = fig("b", 50, 0, 100, 10, 1);
    expect(conCentroEn([a, b], { x: -1, y: -1, width: 60, height: 20 }).map((e) => e.id)).toEqual(["a"]);
  });
});
