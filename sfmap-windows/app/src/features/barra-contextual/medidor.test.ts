import { describe, expect, it } from "vitest";
import { crearMedidor, trocear } from "./medidor";

const m = crearMedidor({ ancho: (t, e) => [...t].length * e.size * 0.5, altoNatural: (e) => e.size * 1.25 });
const est = { family: "montserrat", weight: 500, size: 10 };

describe("trocear (Texto.swift:114-142)", () => {
  it("espacios agrupados; guion y barra se quedan pegados a la palabra anterior", () => {
    expect(trocear("uno  dos auto-movil a/b")).toEqual(["uno", "  ", "dos", " ", "auto-", "movil", " ", "a/", "b"]);
  });
});

describe("cortar y ajustar (SPEC 3.2)", () => {
  it("corta en palabras sin pasar del ancho y respeta los saltos escritos; un parrafo vacio es una linea vacia", () => {
    const r = m.cortar("uno dos tres\n\ncuatro", est, 55);
    expect(r.lineas).toEqual(["uno dos ", "tres", "", "cuatro"]);
    expect(r.alto).toBe(4 * 12.5);
  });
  it("un espacio al inicio de renglon no cuenta", () => {
    expect(m.cortar("aaaa bbbb", est, 20).lineas).toEqual(["aaaa", "bbbb"]);
  });
  it("una palabra que no cabe se PARTE con busqueda binaria", () => {
    expect(m.cortar("abcdefghij", est, 20).lineas).toEqual(["abcd", "efgh", "ij"]);
  });
  it("el alto de linea usa lineHeight si existe, si no el natural de la fuente", () => {
    expect(m.cortar("a", { ...est, lineHeight: 2 }, 100).alto).toBe(20);
    expect(m.cortar("a", est, 100).alto).toBe(12.5);
  });
  it("ajustar baja el tamano de 1 en 1 hasta que cabe, con suelo", () => {
    const r = m.ajustar("uno dos tres cuatro", { ...est, size: 20 }, { maxAncho: 100, maxAlto: 30 });
    expect(r.tamano).toBeLessThan(20);
    expect(r.alto).toBeLessThanOrEqual(30);
    const piso = m.ajustar("uno dos tres cuatro", { ...est, size: 20 }, { maxAncho: 20, maxAlto: 1, minTamano: 11 });
    expect(piso.tamano).toBe(11);
  });
});
