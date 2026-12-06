import { describe, expect, it } from "vitest";
import type { Elemento } from "../modelo";
import { fuenteCss } from "./fuentes";
import {
  alineacionDe, barrasSilueta, baseEnPixel, engroseSuavizado, estiloDe, legible, lineasBloque, partesDe, xAlineada,
} from "./maqueta";

describe("estilo y partes (Texto.swift:21-31; Modelo.swift:60-70)", () => {
  it("defaults de lectura", () => {
    expect(estiloDe(undefined)).toEqual({
      familia: "montserrat", peso: 500, tamano: 16, interlineado: undefined, espaciado: undefined,
      cursiva: false, subrayado: false, tachado: false,
    });
    const s = estiloDe({ family: "caveat", weight: 650, size: 30, lineHeight: 1.4, letterSpacing: 2, italic: true, underline: true });
    expect(s).toMatchObject({ familia: "caveat", peso: 650, tamano: 30, interlineado: 1.4, espaciado: 2, cursiva: true, subrayado: true, tachado: false });
  });
  it("partes solo en shape; kind default title; lineas solo cadenas", () => {
    const e = { type: "shape", x: 10, y: 20, text: [{ lines: ["a", 3, "b"], x: 4, width: 50, height: 40 }, "basura"] } as unknown as Elemento;
    const p = partesDe(e);
    expect(p).toHaveLength(1);
    expect(p[0]).toMatchObject({ kind: "title", lineas: ["a", "b"], x: 4, y: 0, ancho: 50, alto: 40 });
    expect(partesDe({ type: "text", text: "hola" } as Elemento)).toEqual([]);
  });
  it("bloque sin lines pinta el texto entero (Pintor.swift:440)", () => {
    expect(lineasBloque({ type: "text", text: "uno dos" } as Elemento)).toEqual(["uno dos"]);
    expect(lineasBloque({ type: "text", text: "x", lines: ["a", "b"] } as Elemento)).toEqual(["a", "b"]);
  });
});

describe("alineacion (Modelo.swift:75-83; Pintor.swift:401-405)", () => {
  it("text: align o left; figura compilada left, a mano center; textAlign manda", () => {
    expect(alineacionDe({ type: "text" } as Elemento)).toBe("left");
    expect(alineacionDe({ type: "text", align: "center" } as Elemento)).toBe("center");
    expect(alineacionDe({ type: "shape" } as Elemento)).toBe("center");
    expect(alineacionDe({ type: "shape", origin: {} } as Elemento)).toBe("left");
    expect(alineacionDe({ type: "shape", textAlign: "right" } as Elemento)).toBe("right");
  });
  it("x por alineacion con el ancho de la linea", () => {
    expect(xAlineada("left", 10, 100, 40)).toBe(10);
    expect(xAlineada("center", 10, 100, 40)).toBe(40);
    expect(xAlineada("right", 10, 100, 40)).toBe(70);
  });
});

describe("nivel de detalle (Pintor.swift:64-92)", () => {
  it("barra si tamano*zoom < 2,6, solo con detalle", () => {
    expect(legible(20, 0.13, true)).toBe(true);
    expect(legible(20, 0.12, true)).toBe(false);
    expect(legible(20, 0.01, false)).toBe(true);
  });
  it("barras: ancho min(caja, n*t*0,52), alto t*0,5, y = arriba + i*lineH + t*0,25, alineadas", () => {
    const b = barrasSilueta(["abcd", "a".repeat(100)], 0, 100, 200, 30, 10, "center");
    expect(b[0]).toEqual({ x: 100 - 10.4, y: 102.5, width: 20.8, height: 5 });
    expect(b[1]).toEqual({ x: 0, y: 132.5, width: 200, height: 5 });
  });
});

describe("pixel de CoreText (medido contra la referencia)", () => {
  it("la base cae en el pixel de abajo", () => {
    expect(baseEnPixel(10.04, 1, 0)).toBe(11);
    expect(baseEnPixel(10.6, 1, 0)).toBe(11);
    expect(baseEnPixel(11, 1, 0)).toBe(11);
    expect(baseEnPixel(100, 0.25, -35)).toBe(100);
    expect(baseEnPixel(101, 0.25, -35)).toBe(104);
  });
  it("engrosado: nada hasta 8 ppem, crece y se topa en 0,3", () => {
    expect(engroseSuavizado(8)).toBe(0);
    expect(engroseSuavizado(10)).toBeCloseTo(0.16);
    expect(engroseSuavizado(40)).toBe(0.3);
  });
});

describe("fuentes (Fuentes.swift:66-93; SPEC C-3.1)", () => {
  it("familia CSS, peso del eje, cursiva solo con archivo italic", () => {
    expect(fuenteCss("montserrat", 750, 24, false)).toBe(`750 24px "Montserrat", sans-serif`);
    expect(fuenteCss("montserrat", 800, 30, true)).toBe(`400 30px "Helvetica Neue", Helvetica, Arial, sans-serif`);
    expect(fuenteCss("cormorant", 700, 162, true)).toBe(`italic 700 162px "Cormorant Garamond", sans-serif`);
    expect(fuenteCss("roboto-slab", 500, 16, true)).toBe(`500 16px "Roboto Slab", sans-serif`);
    expect(fuenteCss("desconocida", 500, 16, true)).toBe(`500 16px "Montserrat", sans-serif`);
    expect(fuenteCss("jetbrains-mono", 5000, 14, false)).toBe(`1000 14px "JetBrains Mono", sans-serif`);
  });
});
