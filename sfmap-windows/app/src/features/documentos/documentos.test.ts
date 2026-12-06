import { describe, expect, it } from "vitest";
import {
  anchoDesde, anchoHtml, escalar, guardarAnchoDoc, guardarEscalaDoc, leerAnchoDoc, leerAnchoHtml, leerEscalaDoc,
} from "./preferencias";
import { claveCache, esHtml } from "./servicio";

function almacen(inicial: Record<string, string> = {}) {
  const m = new Map(Object.entries(inicial));
  return { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => void m.set(k, v), m };
}

describe("preferencias de documento (SPEC B-1.10; main.swift:43-48, 816-823; PanelDoc.swift:280-295, 495-498)", () => {
  it("anchoDoc: 820 por defecto; menos de 600 es del default viejo; tope 1100", () => {
    expect(leerAnchoDoc(almacen())).toBe(820);
    expect(leerAnchoDoc(almacen({ "sfmap.anchoDoc": "470" }))).toBe(820);
    expect(leerAnchoDoc(almacen({ "sfmap.anchoDoc": "700" }))).toBe(700);
    expect(leerAnchoDoc(almacen({ "sfmap.anchoDoc": "1500" }))).toBe(1100);
    expect(leerAnchoDoc(almacen({ "sfmap.anchoDoc": "basura" }))).toBe(820);
    expect(leerAnchoDoc(null)).toBe(820);
  });
  it("anchoHTML: 56 % de la ventana si no hay guardado, siempre deja 360 de lienzo", () => {
    expect(leerAnchoHtml(1000, almacen())).toBe(560);
    expect(leerAnchoHtml(1000, almacen({ "sfmap.anchoHTML": "900" }))).toBe(640);
    expect(anchoHtml(100, 1000)).toBe(320);
    expect(anchoHtml(900, 500)).toBe(280);
  });
  it("ancho por el asa: 320..1100 desde la x del puntero", () => {
    expect(anchoDesde(400, 1200, 1)).toBe(800);
    expect(anchoDesde(1100, 1200, 1)).toBe(320);
    expect(anchoDesde(0, 2400, 1)).toBe(1100);
    expect(anchoDesde(400, 1200, 2)).toBe(1000);
  });
  it("docEscala: 1 por defecto, 0,7..1,8 a pasos de 0,1 y 0 la devuelve a 1", () => {
    expect(leerEscalaDoc(almacen())).toBe(1);
    expect(leerEscalaDoc(almacen({ "sfmap.docEscala": "3" }))).toBe(1.8);
    expect(escalar(1, 1)).toBe(1.1);
    expect(escalar(1.75, 1)).toBe(1.8);
    expect(escalar(0.7, -1)).toBe(0.7);
    expect(escalar(1.3, 0)).toBe(1);
    expect(escalar(0.8, 1)).toBe(0.9);
  });
  it("se guardan con las claves del original", () => {
    const a = almacen();
    guardarAnchoDoc(900, a);
    guardarEscalaDoc(1.2, a);
    expect(Object.fromEntries(a.m)).toEqual({ "sfmap.anchoDoc": "900", "sfmap.docEscala": "1.2" });
  });
});

describe("servicio de documentos", () => {
  it("esHtml mira la extension sin la ancla", () => {
    expect(esHtml("a/b.HTM#x")).toBe(true);
    expect(esHtml("a/b.md#x.html")).toBe(false);
  });
  it("la clave de la cache es el sha256 de la ruta (EmbedHTML.swift:168-169)", async () => {
    expect(await claveCache("abc")).toBe("ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad");
  });
});
