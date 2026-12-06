import { describe, expect, it } from "vitest";
import type { Elemento } from "../modelo";
import { temaClaro } from "../tema";
import {
  pintarFlechaGiro, pintarGuias, pintarManijas, pintarPuertos, pintarSelloEnlace, pintarSeleccion, pintarVeloRecorte,
} from "./pintores";

function grabadora() {
  const ops: [string, ...unknown[]][] = [];
  const estado: Record<string, unknown> = {};
  const ctx = new Proxy({}, {
    get: (_, k: string) => (k in estado ? estado[k] : (...a: unknown[]) => { ops.push([k, ...a]); }),
    set: (_, k: string, v) => { estado[k] = v; ops.push([`=${k}`, v]); return true; },
  }) as unknown as CanvasRenderingContext2D;
  const n = (nombre: string) => ops.filter((o) => o[0] === nombre).length;
  return { ctx, ops, n };
}
const R = { x: 100, y: 200, width: 80, height: 40 };

describe("pintores de superposicion", () => {
  it("seleccion: marco de 1,5/z inflado 4/z", () => {
    const { ctx, ops } = grabadora();
    pintarSeleccion(ctx, R, 2, temaClaro);
    expect(ops.find((o) => o[0] === "strokeRect")).toEqual(["strokeRect", 98, 198, 84, 44]);
    expect(ops).toContainEqual(["=lineWidth", 0.75]);
    expect(ops).toContainEqual(["=strokeStyle", temaClaro.seleccion]);
  });

  it("manijas de una figura: 8 cuadradas de 9/z + tirador de giro; trazo 1,5/z", () => {
    const { ctx, ops, n } = grabadora();
    pintarManijas(ctx, R, false, 3, temaClaro);
    expect(n("arcTo")).toBe(32);
    expect(n("ellipse")).toBe(1);
    expect(n("fill")).toBe(9);
    expect(ops).toContainEqual(["=lineWidth", 0.5]);
    const giro = ops.find((o) => o[0] === "ellipse")!;
    expect(giro.slice(1, 4)).toEqual([140, 200 - 26 / 3, 1.5]);
  });

  it("manijas de texto: 6 redondas de 6/z, sin n ni s, borde del texto al 45 %", () => {
    const { ctx, ops, n } = grabadora();
    pintarManijas(ctx, R, true, 1, temaClaro);
    expect(n("ellipse")).toBe(6);
    expect(n("arcTo")).toBe(0);
    expect(ops).toContainEqual(["=lineWidth", 1]);
    const bordes = ops.filter((o) => o[0] === "=strokeStyle").map((o) => o[1] as string);
    expect(bordes.every((b) => b !== temaClaro.seleccion)).toBe(true);
  });

  it("puertos: 4 circulos de 6,5/z; el activo crece 35 % y se rellena de acento", () => {
    const e = { id: "a", type: "shape", x: 100, y: 200, width: 80, height: 40 } as Elemento;
    const { ctx, ops, n } = grabadora();
    pintarPuertos(ctx, e, "e", 2, temaClaro);
    expect(n("ellipse")).toBe(4);
    const radios = ops.filter((o) => o[0] === "ellipse").map((o) => o[3] as number);
    expect(radios).toEqual([3.25, 3.25 * 1.35, 3.25, 3.25]);
    const rellenos = ops.filter((o) => o[0] === "=fillStyle").map((o) => o[1]);
    expect(rellenos[1]).toBe(temaClaro.acento);
    expect(rellenos[0]).not.toBe(temaClaro.acento);
  });

  it("flechita de giro: arco de radio 6/z de 0,5 a 5,3 rad, trazo redondo, centro a 13/z hacia fuera", () => {
    const { ctx, ops } = grabadora();
    pintarFlechaGiro(ctx, R, "nw", 2, temaClaro);
    expect(ops.find((o) => o[0] === "arc")).toEqual(["arc", 100 - 6.5, 200 - 6.5, 3, 0.5, 5.3, false]);
    expect(ops).toContainEqual(["=lineCap", "round"]);
    expect(ops).toContainEqual(["=lineWidth", 0.9]);
  });

  it("guias: rosa fijo #ff2d95 de 1/z; sin guias no toca el contexto", () => {
    const vacia = grabadora();
    pintarGuias(vacia.ctx, [], 1);
    expect(vacia.ops).toEqual([]);
    const { ctx, ops } = grabadora();
    pintarGuias(ctx, [{ eje: "x", valor: 50, desde: 0, hasta: 100 }, { eje: "y", valor: 30, desde: 5, hasta: 90 }], 4);
    expect(ops).toContainEqual(["=strokeStyle", "#ff2d95"]);
    expect(ops).toContainEqual(["=lineWidth", 0.25]);
    expect(ops.filter((o) => o[0] === "moveTo")).toEqual([["moveTo", 50, 0], ["moveTo", 5, 30]]);
  });

  it("velo de recorte: relleno par-impar con la vista y el rect que se conserva", () => {
    const { ctx, ops } = grabadora();
    pintarVeloRecorte(ctx, { x: -500, y: -500, width: 2000, height: 1000 }, R, 1, temaClaro);
    expect(ops.filter((o) => o[0] === "rect").length).toBe(2);
    expect(ops).toContainEqual(["fill", "evenodd"]);
    expect(ops).toContainEqual(["=fillStyle", "rgba(0,0,0,0.45)"]);
    expect(ops.filter((o) => o[0] === "lineTo").length).toBe(4);
  });

  it("sello de enlace: solo con `link`; en panorama con openOnClick se oculta", () => {
    const e = { id: "a", type: "shape", x: 0, y: 0, width: 100, height: 50, link: "https://x.test", opacity: 0.5 } as Elemento;
    const sin = grabadora();
    pintarSelloEnlace(sin.ctx, { ...e, link: "  " } as Elemento, 1, temaClaro);
    expect(sin.ops).toEqual([]);
    const con = grabadora();
    pintarSelloEnlace(con.ctx, e, 1, temaClaro);
    expect(con.ops).toContainEqual(["=globalAlpha", 0.45]);
    expect(con.ops.find((o) => o[0] === "ellipse")!.slice(1, 4)).toEqual([100 - 7 - 6, 7 + 6, 7]);
    const lejos = grabadora();
    pintarSelloEnlace(lejos.ctx, { ...e, openOnClick: true } as Elemento, 0.5, temaClaro);
    expect(lejos.ops).toEqual([]);
  });
});
