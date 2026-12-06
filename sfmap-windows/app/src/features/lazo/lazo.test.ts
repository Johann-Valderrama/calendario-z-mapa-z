import { describe, expect, it } from "vitest";
import type { Elemento } from "../modelo";
import { arrancar, avanzar, error, esLazo, inicial, k, nuevoVivo, reiniciar, zonaCorrer, zonaRegreso, zonaReiniciar } from "./lazo";

function correrHastaFin(v: ReturnType<typeof nuevoVivo>, dt = 1 / 60) {
  arrancar(v);
  let s = 0;
  while (v.corriendo && s < 100) { avanzar(v, dt); s += dt; }
  return s;
}

describe("lazo (Lazo.swift:23-82)", () => {
  it("arranca en 0,12 y cada vuelta a HACER sube 0,17 hasta LLEGAR", () => {
    const v = nuevoVivo();
    correrHastaFin(v);
    expect(v.vueltas).toBe(4);
    expect(v.resultado).toBeCloseTo(0.8);
    expect(v.veredicto).toBe("LLEGÓ");
    expect(v.terminado).toBe(true);
    expect(error(v)).toBe(0);
  });

  it("los tramos duran 0,5/0,5/0,5/0,9/0,5 s", () => {
    const v = nuevoVivo();
    const s = correrHastaFin(v, 0.001);
    expect(s).toBeGreaterThan(7.69);
    expect(s).toBeLessThan(7.72);
  });

  it("sin flecha de regreso es un DAG: entrega sin llegar tras una vuelta", () => {
    const v = nuevoVivo();
    v.regreso = false;
    correrHastaFin(v);
    expect(v.vueltas).toBe(1);
    expect(v.veredicto).toBe("ENTREGÓ SIN LLEGAR");
  });

  it("reiniciar vuelve al mapa quieto", () => {
    const v = nuevoVivo();
    arrancar(v); avanzar(v, 0.6);
    reiniciar(v);
    expect(v).toMatchObject({ seg: -1, corriendo: false, resultado: 0.12, vueltas: 0, caliente: -1 });
  });
});

describe("elemento lazo", () => {
  const e = { id: "l", type: "shape", x: 100, y: 50, width: 800, height: 420, mecanismo: { tipo: "lazo", valor: 0.5 } } as Elemento;
  it("se reconoce y lee su referencia inicial", () => {
    expect(esLazo(e)).toBe(true);
    expect(esLazo({ ...e, mecanismo: {} } as Elemento)).toBe(false);
    expect(inicial(e)).toBe(0.5);
    expect(inicial({ ...e, mecanismo: { tipo: "lazo" } } as Elemento)).toBe(0.35);
  });
  it("botones en fila, escala k por alto (Lazo.swift:139-154)", () => {
    expect(k(e)).toBe(1);
    expect(zonaCorrer(e)).toEqual({ x: 140, y: 50 + 420 - 62 - 44, width: 180, height: 44 });
    expect(zonaRegreso(e).x).toBe(140 + 180 + 14);
    expect(zonaReiniciar(e)).toMatchObject({ x: 334 + 250 + 14, width: 130 });
    expect(k({ ...e, height: 2000 } as Elemento)).toBe(3);
  });
});
