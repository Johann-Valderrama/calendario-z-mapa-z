import { describe, expect, it } from "vitest";
import type { Elemento } from "../modelo";
import type { InfoPintado } from "../lienzo";
import { temaClaro } from "../tema";
import { pintarBloqueTexto, pintarTextoLigado } from "./pintor";

function falso(zoom = 1) {
  const r = { textos: [] as [string, number, number, string][], rects: [] as [string, number, number, number, number][],
    rrects: [] as number[][], trazos: 0, kerning: "", espaciado: "", font: "" };
  let fill = "";
  const ctx = {
    set fillStyle(v: string) { fill = v; }, get fillStyle() { return fill; },
    strokeStyle: "", lineWidth: 0, lineJoin: "", textAlign: "", textBaseline: "",
    set font(v: string) { r.font = v; }, set letterSpacing(v: string) { r.espaciado = v; },
    set fontKerning(v: string) { r.kerning = v; },
    getTransform: () => ({ a: zoom, b: 0, c: 0, d: zoom, e: 0, f: 0 }),
    measureText: (s: string) => ({ width: s.length * 10 }),
    fillText: (s: string, x: number, y: number) => r.textos.push([s, x, y, fill]),
    strokeText: () => { r.trazos++; },
    fillRect: (x: number, y: number, w: number, h: number) => r.rects.push([fill, x, y, w, h]),
    roundRect: (...a: number[]) => r.rrects.push(a),
    beginPath() {}, fill() {}, save() {}, restore() {},
  };
  return { ctx: ctx as unknown as CanvasRenderingContext2D, r };
}
const info = (o: Partial<InfoPintado> = {}) =>
  ({ zoom: 1, detalle: true, editando: false, exportando: false, tema: temaClaro, ...o }) as InfoPintado;

const figura = (texto: unknown[], extra: Record<string, unknown> = {}) =>
  ({ type: "shape", x: 100, y: 200, width: 300, height: 100, text: texto, ...extra }) as unknown as Elemento;
const parte = (o: Record<string, unknown>) => ({ kind: "title", x: 10, y: 20, width: 200, height: 60, lines: ["ab", "abcd"], style: { size: 20 }, ...o });

describe("texto ligado (Pintor.swift:367-432)", () => {
  it("lineH = alto/n, base = y + parte.y + i*lineH + t*0,82 (en el pixel de abajo), centrado por defecto", () => {
    const { ctx, r } = falso();
    pintarTextoLigado(ctx, figura([parte({})]), info());
    expect(r.textos).toEqual([["ab", 200, 237, temaClaro.tituloTexto], ["abcd", 190, 267, temaClaro.tituloTexto]]);
    expect(r.kerning).toBe("none");
    expect(r.espaciado).toBe("0px");
    expect(r.trazos).toBe(2);
  });
  it("color por parte, chip con fondo e inset 8, compilado a la izquierda", () => {
    const { ctx, r } = falso();
    pintarTextoLigado(ctx, figura([parte({ kind: "chip", lines: ["x"] }), parte({ kind: "caption", lines: ["y"] })], { origin: {} }), info());
    expect(r.rrects).toEqual([[110, 220, 200, 60, 5]]);
    expect(r.textos[0]).toEqual(["x", 118, 237, temaClaro.chipTexto]);
    expect(r.textos[1][3]).toBe(temaClaro.pieTexto);
  });
  it("resaltado antes del texto, subrayado y tachado con el color del texto", () => {
    const { ctx, r } = falso();
    const e = figura([parte({ lines: ["ab"], style: { size: 20, underline: true, strike: true } })],
      { origin: {}, color: { explicit: true, highlight: "#ffe050", text: "#112233" } });
    pintarTextoLigado(ctx, e, info());
    const base = 236.4;
    expect(r.rects[0][0]).toBe("#ffe050");
    expect(r.rects[0].slice(1)).toEqual([107, base - 17.2, 26, 23.2].map((v) => expect.closeTo(v, 6)));
    expect(r.rects[1][0]).toBe(r.textos[0][3]);
    expect(r.rects[1][2]).toBeCloseTo(base + 2.8);
    expect(r.rects[2][2]).toBeCloseTo(base - 5.6);
    expect(r.rects[1][4]).toBe(1.1);
  });
  it("en edicion no pinta nada; con zoom lejano pinta silueta", () => {
    const a = falso();
    pintarTextoLigado(a.ctx, figura([parte({ kind: "chip" })]), info({ editando: true }));
    expect(a.r.textos.length + a.r.rrects.length).toBe(0);
    const b = falso(0.1);
    pintarTextoLigado(b.ctx, figura([parte({})]), info({ zoom: 0.1 }));
    expect(b.r.textos).toHaveLength(0);
    expect(b.r.rects).toHaveLength(2);
  });
});

describe("bloque de texto libre (Pintor.swift:435-468)", () => {
  it("lineH = t * (interlineado ?? 1,25), color titulo, alineacion align", () => {
    const { ctx, r } = falso();
    const e = { type: "text", x: 0, y: 0, width: 100, align: "right", lines: ["a", "bb"], style: { size: 20 } } as unknown as Elemento;
    pintarBloqueTexto(ctx, e, info());
    expect(r.textos).toEqual([["a", 90, 17, temaClaro.tituloTexto], ["bb", 80, 42, temaClaro.tituloTexto]]);
  });
  it("sin nivel de detalle (export) siempre pinta letra", () => {
    const { ctx, r } = falso(0.01);
    pintarBloqueTexto(ctx, { type: "text", text: "hola", style: { size: 20 } } as unknown as Elemento, info({ zoom: 0.01, detalle: false }));
    expect(r.textos).toHaveLength(1);
    expect(r.trazos).toBe(0);
  });
});
