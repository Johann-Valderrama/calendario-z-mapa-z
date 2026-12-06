import { describe, expect, it } from "vitest";
import { GRUPOS, HERRAMIENTAS, cajaDeCreacion, defDe, deArrastre, deToque, normalizar, textoGlobo } from "./catalogo";
import { colorEnCuadro, hexARgb, hsvARgb, rgbAHex, rgbAHsv } from "./color";
import { CURSOR_LAPIZ, CURSOR_MARCADOR, cursorDe } from "./cursores";
import { GROSORES_TINTA, grosorTintaAjustado } from "./ajustes";
import { entraMuestra, puntoDeMuestra } from "./tinta-captura";

describe("catalogo (A-5.1, A-6.13)", () => {
  it("23 herramientas y 8 grupos en el orden del original", () => {
    expect(HERRAMIENTAS).toHaveLength(23);
    expect(GRUPOS.map((g) => g.id)).toEqual(["puntero", "nota", "texto", "formas", "conector", "seccion", "tinta", "insertar"]);
    expect(GRUPOS.flatMap((g) => g.items).sort()).toEqual(HERRAMIENTAS.map((h) => h.id).sort());
  });
  it("las letras de A-6.13", () => {
    const teclas = Object.fromEntries(HERRAMIENTAS.filter((h) => h.tecla).map((h) => [h.tecla, h.id]));
    expect(teclas).toEqual({ V: "seleccionar", H: "pan", N: "sticky", L: "text", R: "rect", O: "ellipse", C: "connector", S: "section", P: "pen", M: "highlighter", E: "eraser" });
  });
  it("de arrastre y de toque (Herramientas.swift:19-22)", () => {
    expect(HERRAMIENTAS.filter((h) => deArrastre(h.id)).map((h) => h.id)).toEqual(
      ["text", "rect", "ellipse", "triangle", "diamond", "star", "pill", "hexagon", "arrow", "section"]);
    expect(HERRAMIENTAS.filter((h) => deToque(h.id)).map((h) => h.id).sort()).toEqual(["code", "embed", "sticky", "table"]);
  });
  it("globo: nombre + variantes", () => {
    expect(textoGlobo("Lápiz", 3)).toBe("Lápiz  ·  3 variantes");
    expect(textoGlobo("Nota", 1)).toBe("Nota");
    expect(defDe("connector")?.rotulo).toBe("Codos");
  });
  it("A-7.14: menos de 12 px en un eje = clic: figura 180x120 centrada, texto 420x60 desde el clic", () => {
    const a = { x: 100, y: 100 };
    expect(cajaDeCreacion("rect", normalizar(a, { x: 105, y: 300 }), a)).toEqual({ x: 10, y: 40, width: 180, height: 120 });
    expect(cajaDeCreacion("text", normalizar(a, { x: 100, y: 100 }), a)).toEqual({ x: 100, y: 100, width: 420, height: 60 });
    expect(cajaDeCreacion("rect", normalizar(a, { x: 40, y: 220 }), a)).toEqual({ x: 40, y: 100, width: 60, height: 120 });
  });
});

describe("tinta con raton (A-7.16, 7.17)", () => {
  it("cuantiza: x,y a 2 decimales, presion a 4, t a 1 decimal desde el pulsar", () => {
    const q = puntoDeMuestra({ pantalla: { x: 0, y: 0 }, mundo: { x: 1.23456, y: 2.34567 }, presion: 0.123456, inclinacion: null, tiempo: 1012.34 }, 1000);
    expect(q).toEqual({ x: 1.23, y: 2.35, p: 0.1235, ix: 0, iy: 0, t: 12.3 });
  });
  it("descarta muestras pegadas (menos de 0,3 y de 0,02 de presion), pero entra si la presion cambio", () => {
    const u = { x: 0, y: 0, p: 0.5, ix: 0, iy: 0, t: 0 };
    expect(entraMuestra({ ...u, x: 0.2 }, u)).toBe(false);
    expect(entraMuestra({ ...u, x: 0.31 }, u)).toBe(true);
    expect(entraMuestra({ ...u, p: 0.53 }, u)).toBe(true);
  });
  it("escalera de grosores: peldano mas cercano con tope", () => {
    expect(GROSORES_TINTA).toEqual([1, 2, 3, 4, 6, 9, 13, 18, 26]);
    expect(grosorTintaAjustado(4, 1)).toBe(6);
    expect(grosorTintaAjustado(26, 1)).toBe(26);
    expect(grosorTintaAjustado(5, -1)).toBe(3);
  });
});

describe("cursores (SPEC 4.6)", () => {
  it("lapiz con punta en 2,22 y marcador en 3.5,20.5; el resto por herramienta", () => {
    expect(CURSOR_LAPIZ).toMatch(/\) 2 22, crosshair$/);
    expect(CURSOR_MARCADOR).toMatch(/\) 3\.5 20\.5, crosshair$/);
    expect(cursorDe("pen")).toBe(CURSOR_LAPIZ);
    expect(cursorDe("seleccionar")).toBe("default");
    expect(cursorDe("pan")).toBe("grab");
    expect(cursorDe("text")).toBe("text");
    expect(cursorDe("rect")).toMatch(/\) 8 8, crosshair$/);
  });
});

describe("color del espectro", () => {
  it("hsv, rgb y hex", () => {
    expect(rgbAHex(hsvARgb({ h: 0, s: 1, v: 1 }))).toBe("#ff0000");
    expect(rgbAHex(hsvARgb({ h: 1 / 3, s: 1, v: 1 }))).toBe("#00ff00");
    expect(rgbAHex(hsvARgb({ h: 0.5, s: 0, v: 1 }))).toBe("#ffffff");
    const v = rgbAHsv(hexARgb("#2563eb")!);
    expect(rgbAHex(hsvARgb(v))).toBe("#2563eb");
    expect(hexARgb("zz")).toBeNull();
    expect(colorEnCuadro(0, 200, 0, 200, 72)).toBe("#ff0000");
    expect(colorEnCuadro(0, 0, 72, 200, 72)).toBe("#000000");
  });
});
