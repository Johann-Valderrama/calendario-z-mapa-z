import { describe, expect, it } from "vitest";
import type { InfoPintado } from "../lienzo";
import { MIN_PX, PASO_BASE, modoFondo, pasoParaZoom, pintarFondo } from "./fondo";
import { temaClaro, temaOscuro } from "./tokens";

function falso() {
  const r = {
    relleno: [] as unknown[][], moveTo: [] as number[][], arcs: [] as number[][], lineTo: [] as number[][],
    fills: 0, strokes: 0, fillStyle: "", strokeStyle: "", lineWidth: 0, dash: null as number[] | null, estilosAlRellenar: [] as string[],
  };
  const ctx = {
    set fillStyle(v: string) { r.fillStyle = v; }, get fillStyle() { return r.fillStyle; },
    set strokeStyle(v: string) { r.strokeStyle = v; }, get strokeStyle() { return r.strokeStyle; },
    set lineWidth(v: number) { r.lineWidth = v; },
    setLineDash(d: number[]) { r.dash = d; },
    fillRect(...a: number[]) { r.relleno.push([r.fillStyle, ...a]); },
    beginPath() {},
    moveTo: (x: number, y: number) => r.moveTo.push([x, y]),
    lineTo: (x: number, y: number) => r.lineTo.push([x, y]),
    arc: (x: number, y: number, rad: number) => r.arcs.push([x, y, rad]),
    fill() { r.fills++; r.estilosAlRellenar.push(r.fillStyle); },
    stroke() { r.strokes++; },
  };
  return { ctx: ctx as unknown as CanvasRenderingContext2D, r };
}
const info = (x: number, y: number, zoom: number, ancho = 200, alto = 100, tema: unknown = temaClaro) =>
  ({ camara: { x, y, zoom, ancho, alto }, zoom, tema }) as unknown as InfoPintado;

describe("paso de la reticula (Pintor.swift:121-127)", () => {
  it("base 20; se duplica bajo 14 px y se divide sobre 56 px", () => {
    expect(PASO_BASE).toBe(20);
    expect(MIN_PX).toBe(14);
    expect(pasoParaZoom(1)).toBe(20);
    expect(pasoParaZoom(0.7)).toBe(20);
    expect(pasoParaZoom(0.69)).toBe(40);
    expect(pasoParaZoom(0.25)).toBe(80);
    expect(pasoParaZoom(0.02)).toBe(1280);
    expect(pasoParaZoom(2.8)).toBe(20);
    expect(pasoParaZoom(2.9)).toBe(10);
    expect(pasoParaZoom(20)).toBe(2.5);
    expect(pasoParaZoom(100)).toBe(0.625);
  });
  it("deja el paso en pantalla entre 14 y 56 px en todo el rango de zoom de la app", () => {
    for (let z = 0.02; z <= 20; z *= 1.07) {
      const px = pasoParaZoom(z) * z;
      expect(px, `zoom ${z}`).toBeGreaterThanOrEqual(MIN_PX - 1e-9);
      expect(px, `zoom ${z}`).toBeLessThanOrEqual(MIN_PX * 4 + 1e-9);
    }
  });
  it("un zoom no valido no cuelga", () => {
    for (const z of [0, -1, NaN, Infinity]) expect(pasoParaZoom(z)).toBe(PASO_BASE);
  });
});

describe("fondo en pantalla", () => {
  it("el modo por defecto es puntos (lo que pinta el original al exportar)", () => {
    expect(modoFondo()).toBe("puntos");
  });
  it("liso: solo rellena con tema.lienzo", () => {
    const { ctx, r } = falso();
    pintarFondo(ctx, info(0, 0, 1), "liso");
    expect(r.relleno).toEqual([["#ffffff", 0, 0, 200, 100]]);
    expect(r.arcs).toHaveLength(0);
    expect(r.strokes + r.fills).toBe(0);
  });
  it("usa el tema de info y cae al claro sin tema", () => {
    const a = falso();
    pintarFondo(a.ctx, info(0, 0, 1, 200, 100, temaOscuro), "liso");
    expect(a.r.relleno[0][0]).toBe("#0a0b10");
    const b = falso();
    pintarFondo(b.ctx, info(0, 0, 1, 200, 100, undefined), "liso");
    expect(b.r.relleno[0][0]).toBe("#ffffff");
  });
  it("puntos: radio 1,1 (no diametro), color reticula, origen ox = W/2 - cam*zoom", () => {
    const { ctx, r } = falso();
    pintarFondo(ctx, info(0, 0, 1), "puntos");
    expect(r.estilosAlRellenar).toEqual(["#eeeef1"]);
    expect(r.arcs.every((a) => a[2] === 1.1)).toBe(true);
    expect(r.arcs[0]).toEqual([0, -10, 1.1]);
    expect(new Set(r.arcs.map((a) => a[0])).size).toBe(11);
    expect(new Set(r.arcs.map((a) => a[1])).size).toBe(7);
    expect(r.arcs).toHaveLength(77);
  });
  it("los puntos se mueven con la camara (reticula de mundo dibujada en pantalla)", () => {
    const { ctx, r } = falso();
    pintarFondo(ctx, info(7, 0, 1), "puntos");
    expect(r.arcs[0][0]).toBeCloseTo(-7, 9);
  });
  it("el punto no crece con el zoom: el radio se queda en 1,1 px", () => {
    const { ctx, r } = falso();
    pintarFondo(ctx, info(0, 0, 3), "puntos");
    expect(new Set(r.arcs.map((a) => a[2]))).toEqual(new Set([1.1]));
    expect(r.arcs[1][0] - r.arcs[0][0]).toBeCloseTo(pasoParaZoom(3) * 3, 9);
  });
  it("cuadricula: lineas de 1 px en x.rounded()+0,5, reticula con alfa 0,75, sin dash", () => {
    const { ctx, r } = falso();
    pintarFondo(ctx, info(0, 0, 1), "cuadricula");
    expect(r.strokeStyle).toBe("rgba(238,238,241,0.75)");
    expect(r.lineWidth).toBe(1);
    expect(r.dash).toEqual([]);
    expect(r.strokes).toBe(1);
    expect(r.arcs).toHaveLength(0);
    expect(r.moveTo[0]).toEqual([0.5, 0]);
    expect(r.lineTo[0]).toEqual([0.5, 100]);
    expect(r.moveTo.filter((p) => p[0] === 0).map((p) => p[1])).toContain(-9.5);
  });
});
