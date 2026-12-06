import { describe, expect, it } from "vitest";
import { ALTO_BARRA, colocarBarra, colocarPanel, conservarOrigen } from "./colocacion";

const cam = { x: 500, y: 400, zoom: 1 };
const VW = 1000, VH = 800;

describe("colocarBarra (BarraContextual.swift:960-979)", () => {
  it("va ARRIBA del elemento, centrada, con 14 px de aire", () => {
    const m = colocarBarra({ x: 400, y: 300, w: 200, h: 100 }, cam, VW, VH, 300);
    expect(m.y).toBe(300 - 14 - ALTO_BARRA);
    expect(m.x).toBe(500 - 150);
  });
  it("con un aire mayor arriba (tirador de giro) la barra sube y, si no cabe, vuelve a saltar abajo con 14", () => {
    expect(colocarBarra({ x: 400, y: 300, w: 200, h: 100 }, cam, VW, VH, 300, 43).y).toBe(300 - 43 - ALTO_BARRA);
    expect(colocarBarra({ x: 400, y: 80, w: 200, h: 100 }, cam, VW, VH, 300, 43).y).toBe(80 + 100 + 14);
  });
  it("si no cabe arriba, salta ABAJO (14 px bajo la caja)", () => {
    const m = colocarBarra({ x: 400, y: 40, w: 200, h: 100 }, cam, VW, VH, 300);
    expect(m.y).toBe(40 + 100 + 14);
  });
  it("si no cabe en ninguno (elemento mas alto que la pantalla) se pega a 10 px del borde inferior", () => {
    const m = colocarBarra({ x: 400, y: -200, w: 200, h: 1200 }, cam, VW, VH, 300);
    expect(m.y).toBe(VH - 10 - ALTO_BARRA);
  });
  it("queda acotada a la pantalla con margen 8, aunque el elemento salga de vista", () => {
    expect(colocarBarra({ x: -900, y: 300, w: 100, h: 100 }, cam, VW, VH, 300).x).toBe(8);
    expect(colocarBarra({ x: 2000, y: 300, w: 100, h: 100 }, cam, VW, VH, 300).x).toBe(VW - 300 - 8);
    expect(colocarBarra({ x: 400, y: 3000, w: 100, h: 100 }, cam, VW, VH, 300).y).toBe(VH - ALTO_BARRA - 8);
  });
  it("sigue a la camara: con zoom 2 la caja cae mas lejos y la barra con ella", () => {
    const m = colocarBarra({ x: 500, y: 400, w: 100, h: 100 }, { x: 500, y: 400, zoom: 2 }, VW, VH, 200);
    expect(m.y).toBe(400 - 14 - 42);
    expect(m.x).toBe((550 - 500) * 2 + 500 - 100);
  });
});

describe("conservarOrigen (BarraContextual.swift:698-711)", () => {
  it("conserva el origen anterior acotado si cambio el ancho", () => {
    expect(conservarOrigen({ x: 700, y: 100 }, VW, VH, 400)).toEqual({ x: 592, y: 100 });
    expect(conservarOrigen({ x: -5, y: 9000 }, VW, VH, 400)).toEqual({ x: 8, y: VH - ALTO_BARRA - 8 });
  });
});

describe("colocarPanel (BarraContextual.swift:1005-1011)", () => {
  const barra = { x: 300, y: 200, w: 400 };
  it("se abre DEBAJO de la barra con 6 px de aire", () => {
    expect(colocarPanel(barra, 200, 100, 0, VW, VH)).toEqual({ x: 300, y: 200 + ALTO_BARRA + 6 });
  });
  it("si no cabe debajo, SALTA ARRIBA (no se acota encima de la barra)", () => {
    expect(colocarPanel({ x: 300, y: 700, w: 400 }, 200, 300, 0, VW, VH)).toEqual({ x: 300, y: 700 - 6 - 300 });
  });
  it("si no cabe en ninguno se acota al borde", () => {
    expect(colocarPanel({ x: 300, y: 300, w: 400 }, 200, 780, 0, VW, VH).y).toBe(Math.min(8, VH - 780 - 8));
  });
  it("desdeX desplaza y x se acota al ancho de la pantalla", () => {
    expect(colocarPanel(barra, 200, 100, -70, VW, VH).x).toBe(230);
    expect(colocarPanel({ x: 900, y: 200, w: 400 }, 200, 100, 0, VW, VH).x).toBe(VW - 200 - 8);
  });
});
