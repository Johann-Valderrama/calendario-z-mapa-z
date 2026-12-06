import { describe, expect, it } from "vitest";
import type { Elemento } from "../modelo";
import { GROSORES_GOMA, alcanza, alcanzados, grosorAjustado, radioMundo, radioPantalla } from "./regla";

const base = (id: string, type: string, x: number, y: number, w: number, h: number, extra: Record<string, unknown> = {}) =>
  ({ id, type, x, y, width: w, height: h, rotation: 0, zIndex: 0, opacity: 1, locked: false, version: 1, createdAt: 1, updatedAt: 1, ...extra }) as unknown as Elemento;

describe("la regla de la goma (Goma.swift, A-7.20, 7.21)", () => {
  it("los 5 tamanos y el radio: el disco de pantalla manda y se acota a [11, 260] de diametro", () => {
    expect(GROSORES_GOMA).toEqual([8, 16, 28, 48, 80]);
    expect(radioPantalla({ grosor: 24, alcance: "tinta" }, 1)).toBe(12);
    expect(radioPantalla({ grosor: 24, alcance: "tinta" }, 0.1)).toBe(5.5);
    expect(radioPantalla({ grosor: 1000, alcance: "todo" }, 1)).toBe(130);
    expect(radioMundo({ grosor: 24, alcance: "tinta" }, 0.1)).toBeCloseTo(55, 6);
  });
  it("el dial: peldano mas cercano con tope", () => {
    expect(grosorAjustado(24, 1)).toBe(48);
    expect(grosorAjustado(24, -1)).toBe(16);
    expect(grosorAjustado(80, 3)).toBe(80);
    expect(grosorAjustado(8, -1)).toBe(8);
    expect(grosorAjustado(30, 0)).toBe(30);
  });
  it("alcance tinta: solo ink; bloqueados nunca", () => {
    const caja = base("c", "shape", 0, 0, 100, 100);
    const tinta = base("t", "ink", 0, 0, 50, 0, { size: 4, points: [{ x: 0, y: 0, pressure: 0.5 }, { x: 50, y: 0, pressure: 0.5 }] });
    const bloq = base("b", "ink", 0, 0, 50, 0, { locked: true, size: 4, points: [{ x: 0, y: 0 }, { x: 50, y: 0 }] });
    expect(alcanza(caja, { x: 50, y: 50 }, 5, "tinta")).toBe(false);
    expect(alcanza(caja, { x: 50, y: 50 }, 5, "todo")).toBe(true);
    expect(alcanza(tinta, { x: 25, y: 6 }, 3, "tinta")).toBe(true);
    expect(alcanza(tinta, { x: 25, y: 60 }, 3, "tinta")).toBe(false);
    expect(alcanza(bloq, { x: 25, y: 0 }, 30, "todo")).toBe(false);
  });
  it("seccion SOLO por su marco; conector por segmento; el resto por distancia a su caja", () => {
    const seccion = base("s", "frame", 0, 0, 400, 400);
    expect(alcanza(seccion, { x: 200, y: 200 }, 10, "todo")).toBe(false);
    expect(alcanza(seccion, { x: 5, y: 200 }, 10, "todo")).toBe(true);
    const con = base("k", "connector", 0, 0, 0, 0, { points: [{ x: 0, y: 0 }, { x: 100, y: 0 }] });
    expect(alcanza(con, { x: 50, y: 8 }, 10, "todo")).toBe(true);
    expect(alcanza(con, { x: 50, y: 30 }, 10, "todo")).toBe(false);
    const fig = base("f", "shape", 100, 100, 50, 50);
    expect(alcanzados([seccion, con, fig], { x: 160, y: 125 }, 12, "todo")).toEqual(["f"]);
  });
});
