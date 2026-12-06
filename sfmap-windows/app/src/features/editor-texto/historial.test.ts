import { describe, expect, it } from "vitest";
import { claseDe, HistorialTexto, type EstadoTexto } from "./historial";

const s = (valor: string, ini = valor.length, fin = ini): EstadoTexto => ({ valor, ini, fin });

describe("HistorialTexto: deshacer propio del editor", () => {
  it("teclear seguido es UN paso; deshacer vuelve al texto de partida y rehacer lo repone", () => {
    const h = new HistorialTexto(s("ab"));
    for (const v of ["abc", "abcd", "abcde"]) h.cambio(s(v), "escribir");
    expect(h.deshacer()).toEqual(s("ab"));
    expect(h.deshacer()).toBeNull();
    expect(h.rehacer()).toEqual(s("abcde"));
  });
  it("mover el cursor, cambiar de clase o un salto de linea cortan la racha", () => {
    const h = new HistorialTexto(s(""));
    h.cambio(s("a"), "escribir");
    h.cambio(s("ab"), "escribir");
    h.seleccion(s("ab", 0));
    h.cambio(s("xab", 1), "escribir");
    h.cambio(s("ab", 0), "borrar");
    h.cambio(s("ab\n", 3), "otro");
    expect(h.deshacer()).toEqual(s("ab", 0));
    expect(h.deshacer()).toEqual(s("xab", 1));
    expect(h.deshacer()).toEqual(s("ab", 0));
    expect(h.deshacer()).toEqual(s(""));
  });
  it("tras deshacer, escribir invalida el rehacer", () => {
    const h = new HistorialTexto(s(""));
    h.cambio(s("a"), "escribir");
    h.deshacer();
    h.cambio(s("b"), "escribir");
    expect(h.rehacer()).toBeNull();
    expect(h.deshacer()).toEqual(s(""));
  });
  it("clases por inputType", () => {
    expect(claseDe("insertText", "a")).toBe("escribir");
    expect(claseDe("insertText", "\n")).toBe("otro");
    expect(claseDe("deleteContentBackward", null)).toBe("borrar");
    expect(claseDe("insertFromPaste", null)).toBe("otro");
  });
});
