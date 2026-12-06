import { describe, expect, it } from "vitest";
import { trazarFigura } from "./camino";

function falso() {
  const ops: (string | number)[][] = [];
  const reg = (n: string) => (...a: number[]) => { ops.push([n, ...a]); };
  const ctx = {
    beginPath: reg("begin"), moveTo: reg("m"), lineTo: reg("l"), closePath: reg("z"), ellipse: reg("ell"), arcTo: reg("arc"),
  } as unknown as CanvasRenderingContext2D;
  return { ctx, ops };
}
const R = { x: 10, y: 20, width: 100, height: 60 };

describe("trazarFigura", () => {
  it("rect: arranca en el medio del lado derecho y baja; radio acotado a la mitad del lado menor", () => {
    const { ctx, ops } = falso();
    trazarFigura(ctx, "rect", R, 500);
    expect(ops[1]).toEqual(["m", 110, 50]);
    expect(ops[2]).toEqual(["arc", 110, 80, 10, 80, 30]);
    const b = falso(); trazarFigura(b.ctx, "rect", R, 8);
    expect(b.ops[2]).toEqual(["arc", 110, 80, 10, 80, 8]);
  });
  it("pill: radio = min(w,h)/2, ignora el radio dado", () => {
    const { ctx, ops } = falso();
    trazarFigura(ctx, "pill", R, 4);
    expect(ops[2]).toEqual(["arc", 110, 80, 10, 80, 30]);
  });
  it("ellipse: elipse inscrita", () => {
    const { ctx, ops } = falso();
    trazarFigura(ctx, "ellipse", R, 0);
    expect(ops[1]).toEqual(["ell", 60, 50, 50, 30, 0, 0, Math.PI * 2]);
  });
  it("triangle usa el poligono del lienzo y cierra", () => {
    const { ctx, ops } = falso();
    trazarFigura(ctx, "triangle", R, 0);
    expect(ops).toEqual([["begin"], ["m", 60, 20], ["l", 110, 80], ["l", 10, 80], ["z"]]);
  });
  it("star: 10 vertices; hexagon 6; arrow 7; diamond 4", () => {
    const n = (f: string) => { const { ctx, ops } = falso(); trazarFigura(ctx, f, R, 0); return ops.filter((o) => o[0] === "m" || o[0] === "l").length; };
    expect([n("star"), n("hexagon"), n("arrow"), n("diamond")]).toEqual([10, 6, 7, 4]);
  });
  it("rect sin tamano no traza nada y no revienta", () => {
    const { ctx, ops } = falso();
    trazarFigura(ctx, "rect", { x: 0, y: 0, width: 0, height: 50 }, 5);
    expect(ops).toEqual([["begin"]]);
  });
});
