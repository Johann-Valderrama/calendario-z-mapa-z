import { describe, expect, it } from "vitest";
import type { Elemento } from "../modelo";
import { limitesPagina } from "./pagina";

const e = (o: Record<string, unknown>) => o as unknown as Elemento;

describe("limitesPagina", () => {
  it("vacia -> null", () => expect(limitesPagina([])).toBeNull());
  it("union de cajas, +60 por lado", () => {
    const r = limitesPagina([
      e({ id: "a", type: "shape", x: 0, y: 0, width: 100, height: 50 }),
      e({ id: "b", type: "shape", x: 200, y: 100, width: 100, height: 100 }),
    ])!;
    expect(r).toEqual({ x: -60, y: -60, width: 420, height: 320 });
  });
  it("un conector sin ancho no cuenta como caja, pero su camino si", () => {
    const r = limitesPagina([
      e({ id: "a", type: "shape", x: 0, y: 0, width: 10, height: 10 }),
      e({ id: "c", type: "connector", routing: "ortogonal", points: [{ x: 0, y: 0 }, { x: 500, y: 0 }] }),
    ])!;
    expect(r.x + r.width).toBe(560);
  });
  it("conector de 1 punto se ignora; texto sin ancho cuenta", () => {
    expect(limitesPagina([e({ id: "c", type: "connector", points: [{ x: 0, y: 0 }] })])).toBeNull();
    expect(limitesPagina([e({ id: "t", type: "text", x: 5, y: 5, width: 0, height: 0 })])).not.toBeNull();
  });
});
