import { describe, expect, it } from "vitest";
import type { Elemento } from "../modelo";
import {
  ajustarAngulo, anguloHacia, cajaEnDireccion, cajaFantasma, cajaProporcional, candidatoConexion, cursorDeManija,
  dentroDeMarco, expandirSeleccion, imantar, normalizarRect, opuesto, redimensionar,
} from "./geometria";

const G = Math.PI / 180;
const fig = (id: string, x: number, y: number, w = 100, h = 60, extra: Record<string, unknown> = {}): Elemento =>
  ({ id, type: "shape", shape: "rect", x, y, width: w, height: h, zIndex: 1, ...extra }) as Elemento;

describe("giro (Geometria.swift:113-124)", () => {
  it("imanta a 90 dentro de 5 grados y deja el resto", () => {
    expect(ajustarAngulo(4 * G, false)).toBe(0);
    expect(ajustarAngulo(93 * G, false)).toBeCloseTo(Math.PI / 2);
    expect(ajustarAngulo(10 * G, false)).toBeCloseTo(10 * G);
  });
  it("con Shift, escalones de 15", () => {
    expect(ajustarAngulo(22 * G, true)).toBeCloseTo(15 * G);
    expect(ajustarAngulo(23 * G, true)).toBeCloseTo(30 * G);
  });
  it("el cero esta arriba", () => {
    expect(anguloHacia({ x: 0, y: 0 }, { x: 0, y: -10 })).toBeCloseTo(0);
    expect(anguloHacia({ x: 0, y: 0 }, { x: 10, y: 0 })).toBeCloseTo(Math.PI / 2);
  });
});

describe("redimensionar (Geometria.swift:325-353)", () => {
  const R = { x: 0, y: 0, width: 200, height: 100 };
  it("el lado deforma en un eje", () => {
    expect(redimensionar(R, "e", { x: 50, y: 30 }, false)).toEqual({ x: 0, y: 0, width: 250, height: 100 });
    expect(redimensionar(R, "n", { x: 0, y: 20 }, false)).toEqual({ x: 0, y: 20, width: 200, height: 80 });
  });
  it("la esquina proporcional manda el eje que mas se movio", () => {
    expect(redimensionar(R, "se", { x: 100, y: 10 }, true)).toEqual({ x: 0, y: 0, width: 300, height: 150 });
    const nw = redimensionar(R, "nw", { x: -100, y: 0 }, true);
    expect(nw).toEqual({ x: -100, y: -50, width: 300, height: 150 });
  });
  it("normaliza al cruzar el lado opuesto y tiene minimo 8", () => {
    expect(redimensionar(R, "e", { x: -300, y: 0 }, false)).toEqual({ x: -100, y: 0, width: 100, height: 100 });
    expect(redimensionar(R, "e", { x: -198, y: 0 }, false).width).toBe(8);
  });
  it("cada elemento recibe su parte proporcional", () => {
    const vieja = { x: 0, y: 0, width: 200, height: 100 }, nueva = { x: 0, y: 0, width: 400, height: 200 };
    expect(cajaProporcional({ x: 100, y: 50, width: 100, height: 50 }, vieja, nueva)).toEqual({ x: 200, y: 100, width: 200, height: 100 });
  });
  it("cursores", () => {
    expect(cursorDeManija("nw")).toBe("nwse-resize");
    expect(cursorDeManija("ne")).toBe("nesw-resize");
    expect(cursorDeManija("n")).toBe("ns-resize");
    expect(cursorDeManija("w")).toBe("ew-resize");
  });
});

describe("iman (Geometria.swift:433-473)", () => {
  const otro = fig("b", 300, 0);
  it("imanta el borde mas cercano dentro de 7 px de pantalla y pinta la guia entre las dos cajas", () => {
    const r = imantar({ x: 295, y: 200, width: 100, height: 60 }, [otro], 1, new Set());
    expect(r.dx).toBe(5);
    expect(r.dy).toBe(0);
    expect(r.guias).toEqual([{ eje: "x", valor: 300, desde: -16, hasta: 276 }]);
  });
  it("fuera del radio no imanta; el radio es de pantalla (zoom)", () => {
    expect(imantar({ x: 290, y: 200, width: 100, height: 60 }, [otro], 1, new Set()).dx).toBe(0);
    expect(imantar({ x: 290, y: 200, width: 100, height: 60 }, [otro], 0.5, new Set()).dx).toBe(10);
  });
  it("ignora lo seleccionado y los conectores", () => {
    const c = { id: "c", type: "connector", x: 295, y: 0, width: 0, height: 0 } as Elemento;
    expect(imantar({ x: 297, y: 200, width: 100, height: 60 }, [otro, c], 1, new Set(["b"])).guias).toEqual([]);
  });
});

describe("conexion (Geometria.swift:224-233; Crear.swift:246-269)", () => {
  const a = fig("a", 0, 0), b = fig("b", 300, 0, 100, 60, { zIndex: 2 });
  it("candidato exacto, o la caja visual +20 px; nunca el excluido", () => {
    expect(candidatoConexion([a, b], { x: 350, y: 30 }, 1, "a")?.id).toBe("b");
    expect(candidatoConexion([a, b], { x: 415, y: 30 }, 1, "a")?.id).toBe("b");
    expect(candidatoConexion([a, b], { x: 425, y: 30 }, 1, "a")).toBeNull();
    expect(candidatoConexion([a, b], { x: 350, y: 30 }, 1, "b")).toBeNull();
  });
  it("un conector o una tinta no son candidatos", () => {
    const t = { id: "t", type: "ink", x: 600, y: 0, width: 50, height: 50, points: [{ x: 0, y: 0 }, { x: 50, y: 50 }] } as Elemento;
    expect(candidatoConexion([t], { x: 625, y: 25 }, 1, "a")).toBeNull();
  });
  it("fantasma y salto en direccion", () => {
    expect(cajaFantasma({ x: 0, y: 0, width: 100, height: 60 }, { x: 300, y: 40 })).toEqual({ x: 250, y: 0, width: 100, height: 60 });
    expect(cajaFantasma({ x: 0, y: 0, width: 40, height: 20 }, { x: 300, y: 200 })).toEqual({ x: 260, y: 172, width: 80, height: 56 });
    expect(cajaEnDireccion({ x: 0, y: 0, width: 100, height: 60 }, "e")).toEqual({ x: 190, y: 0, width: 100, height: 60 });
    expect(cajaEnDireccion({ x: 0, y: 0, width: 100, height: 60 }, "n")).toEqual({ x: 0, y: -150, width: 100, height: 60 });
    expect(cajaEnDireccion({ x: 0, y: 0, width: 100, height: 60 }, null).x).toBe(190);
    expect(opuesto("n")).toBe("s");
    expect(opuesto(null)).toBeUndefined();
  });
});

describe("seleccion", () => {
  it("expande al grupo completo", () => {
    const els = [fig("a", 0, 0, 10, 10, { groupId: "g" }), fig("b", 0, 0, 10, 10, { groupId: "g" }), fig("c", 0, 0)];
    expect([...expandirSeleccion(els, ["a"])].sort()).toEqual(["a", "b"]);
    expect([...expandirSeleccion(els, ["c"])]).toEqual(["c"]);
  });
  it("marquesina por el CENTRO de la caja", () => {
    const els = [fig("a", 0, 0, 100, 100), fig("b", 200, 0, 100, 100)];
    expect(dentroDeMarco(els, normalizarRect({ x: 120, y: 120 }, { x: 40, y: 40 }))).toEqual(["a"]);
    expect(dentroDeMarco(els, { x: 60, y: 0, width: 40, height: 100 })).toEqual([]);
  });
});
