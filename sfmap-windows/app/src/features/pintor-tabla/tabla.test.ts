import { describe, expect, it } from "vitest";
import type { Elemento } from "../modelo";
import { baseDeFila, celdasDe, geometriaTabla } from "./tabla";

const tabla = (extra: Record<string, unknown>): Elemento =>
  ({ id: "t", type: "table", x: 100, y: 50, width: 300, height: 120, ...extra }) as Elemento;

describe("geometriaTabla (PintorExtra.swift:60-117)", () => {
  it("sin filas no hay nada que pintar", () => {
    expect(geometriaTabla(tabla({}))).toBeNull();
    expect(geometriaTabla(tabla({ cells: [] }))).toBeNull();
  });

  it("sin colWidths las columnas salen parejas y el alto de fila es alto / filas", () => {
    const g = geometriaTabla(tabla({ cells: [["a", "b", "c"], ["d", "e", "f"], ["g", "h", "i"]] }))!;
    expect(g.cols).toBe(3);
    expect(g.anchos).toEqual([100, 100, 100]);
    expect(g.altoFila).toBe(40);
    expect(g.lineasY).toEqual([90, 130]);
    expect(g.lineasX).toEqual([200, 300]);
  });

  it("colWidths se escalan a e.ancho (200 + 100 sobre un ancho de 450 dan 300 + 150)", () => {
    const g = geometriaTabla(tabla({ width: 450, cells: [["a", "b"]], colWidths: [200, 100] }))!;
    expect(g.anchos).toEqual([300, 150]);
    expect(g.lineasX).toEqual([400]);
  });

  it("colWidths de menos de las columnas que hay se ignoran: reparto parejo", () => {
    const g = geometriaTabla(tabla({ cells: [["a", "b", "c"]], colWidths: [10, 20] }))!;
    expect(g.anchos).toEqual([100, 100, 100]);
  });

  it("colWidths de mas: la suma incluye todos, las lineas solo las columnas reales", () => {
    const g = geometriaTabla(tabla({ cells: [["a", "b"]], colWidths: [100, 100, 100] }))!;
    expect(g.anchos).toEqual([100, 100, 100]);
    expect(g.lineasX).toEqual([200]);
  });

  it("rowHeight manda sobre alto / filas", () => {
    const g = geometriaTabla(tabla({ cells: [["a"], ["b"], ["c"]], rowHeight: 20 }))!;
    expect(g.altoFila).toBe(20);
    expect(g.lineasY).toEqual([70, 90]);
  });

  it("filas desiguales: cols es la mas larga; una fila que no es lista cuenta vacia", () => {
    const g = geometriaTabla(tabla({ cells: [["a"], ["b", "c", "d"], 7] }))!;
    expect(g.cols).toBe(3);
    expect(g.filas).toEqual([["a"], ["b", "c", "d"], []]);
  });

  it("headerRow solo vale si es true", () => {
    expect(geometriaTabla(tabla({ cells: [["a"]], headerRow: true }))!.encabezado).toBe(true);
    expect(geometriaTabla(tabla({ cells: [["a"]], headerRow: "yes" }))!.encabezado).toBe(false);
    expect(geometriaTabla(tabla({ cells: [["a"]] }))!.encabezado).toBe(false);
  });

  it("celdasDe acumula la x de cada columna y baseDeFila usa filaTop + altoFila/2 + tamano*0.35", () => {
    const e = tabla({ cells: [["a", "b"], ["c", "d"]], colWidths: [100, 200], rowHeight: 40, height: 80 });
    const g = geometriaTabla(e)!;
    const cs = celdasDe(e, g);
    expect(cs.map((c) => [c.f, c.c, c.x, c.ancho])).toEqual([[0, 0, 100, 100], [0, 1, 200, 200], [1, 0, 100, 100], [1, 1, 200, 200]]);
    expect(baseDeFila(e, g, 0, 15)).toBeCloseTo(50 + 20 + 5.25, 10);
    expect(baseDeFila(e, g, 1, 15)).toBeCloseTo(50 + 40 + 20 + 5.25, 10);
  });
});
