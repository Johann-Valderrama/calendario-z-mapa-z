import { describe, expect, it } from "vitest";
import { aMundo, aVista, minimapaVisible, mundoDe, transformar, visibleDe } from "./geometria";

const cam = { x: 0, y: 0, zoom: 1 };

describe("mundo del minimapa (Minimapa.swift:48-67)", () => {
  it("une todas las cajas y lo que se ve ahora", () => {
    const m = mundoDe([{ x: 0, y: 0, width: 100, height: 50 }, { x: 300, y: 100, width: 100, height: 100 }], { x: 200, y: 100, zoom: 1 }, { ancho: 400, alto: 200 });
    expect(m).toEqual({ x: 0, y: 0, width: 400, height: 200 });
  });
  it("panear al vacio ensancha el mundo con la vista", () => {
    const m = mundoDe([{ x: 0, y: 0, width: 100, height: 100 }], { x: 1000, y: 0, zoom: 1 }, { ancho: 200, alto: 100 })!;
    expect(m.x).toBe(0);
    expect(m.x + m.width).toBe(1100);
  });
  it("sin elementos y sin vista no hay mundo; sin elementos pero con vista, solo la vista", () => {
    expect(mundoDe([], cam, { ancho: 0, alto: 0 })).toBeNull();
    expect(mundoDe([], cam, { ancho: 100, alto: 50 })).toEqual(visibleDe(cam, { ancho: 100, alto: 50 }));
  });
  it("el rectangulo visible depende del zoom", () => {
    expect(visibleDe({ x: 10, y: 20, zoom: 2 }, { ancho: 200, alto: 100 })).toEqual({ x: -40, y: -5, width: 100, height: 50 });
  });
});

describe("transformacion (padding 9, escala = min de los dos ejes)", () => {
  it("un mundo del mismo aspecto llena el area util centrado", () => {
    const t = transformar({ x: 0, y: 0, width: 202, height: 132 });
    expect(t.escala).toBe(1);
    expect([t.dx, t.dy]).toEqual([9, 9]);
  });
  it("manda el eje mas apretado y el mapa queda centrado en el otro", () => {
    const t = transformar({ x: 100, y: 100, width: 404, height: 132 });
    expect(t.escala).toBeCloseTo(0.5);
    expect(aVista({ x: 100, y: 100, width: 404, height: 132 }, t).x).toBeCloseTo(9);
    expect(aVista({ x: 100, y: 100, width: 404, height: 132 }, t).y).toBeCloseTo(9 + (132 - 66) / 2);
  });
  it("cada forma mide al menos 1,5 px", () => {
    const r = aVista({ x: 0, y: 0, width: 1, height: 1 }, { escala: 0.01, dx: 0, dy: 0 });
    expect([r.width, r.height]).toEqual([1.5, 1.5]);
  });
  it("pulsar es la inversa de dibujar: ida y vuelta", () => {
    const t = transformar({ x: -300, y: 50, width: 900, height: 400 });
    const p = { x: 123, y: 321 };
    const v = aVista({ x: p.x, y: p.y, width: 0, height: 0 }, t);
    const m = aMundo({ x: v.x, y: v.y }, t);
    expect(m.x).toBeCloseTo(p.x);
    expect(m.y).toBeCloseTo(p.y);
  });
});

describe("visibilidad (main.swift:715)", () => {
  it("apagado = oculto; con panel abierto y ventana < 1100 = oculto", () => {
    expect(minimapaVisible(false, false, 1600)).toBe(false);
    expect(minimapaVisible(true, true, 1099)).toBe(false);
    expect(minimapaVisible(true, true, 1100)).toBe(true);
    expect(minimapaVisible(true, false, 800)).toBe(true);
  });
});
