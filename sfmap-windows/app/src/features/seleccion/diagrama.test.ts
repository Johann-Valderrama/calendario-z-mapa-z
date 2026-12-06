import { describe, expect, it } from "vitest";
import type { Lienzo } from "../lienzo";
import type { Elemento } from "../modelo";
import { atajoDiagrama, idsDelDiagrama } from "./diagrama";

const e = (id: string, regionId?: string): Elemento => ({ id, type: "shape", ...(regionId ? { origin: { regionId } } : {}) });

function lienzo(elementos: Elemento[], seleccion: string[]): Lienzo {
  return {
    elementos,
    porId: (id: string) => elementos.find((x) => x.id === id),
    seleccion: { lista: seleccion },
  } as unknown as Lienzo;
}

const DOC = [e("a", "R1"), e("b", "R1"), e("c", "R2"), e("d"), e("f", "R1")];

describe("Ctrl+Shift+A (Lienzo.swift:2339-2345)", () => {
  it("sin seleccion elige todo el documento", () => {
    expect(idsDelDiagrama(lienzo(DOC, []))).toEqual(["a", "b", "c", "d", "f"]);
  });

  it("con seleccion elige toda la region compilada del primer seleccionado", () => {
    expect(idsDelDiagrama(lienzo(DOC, ["b"]))).toEqual(["a", "b", "f"]);
    expect(idsDelDiagrama(lienzo(DOC, ["c"]))).toEqual(["c"]);
  });

  it("solo manda el primero de la seleccion", () => {
    expect(idsDelDiagrama(lienzo(DOC, ["c", "a"]))).toEqual(["c"]);
  });

  it("un elemento sin region se elige solo, aunque no exista ya en el documento", () => {
    expect(idsDelDiagrama(lienzo(DOC, ["d"]))).toEqual(["d"]);
    expect(idsDelDiagrama(lienzo(DOC, ["fantasma"]))).toEqual(["fantasma"]);
  });

  it("es un atajo propio, distinto de Ctrl+A", () => {
    expect(atajoDiagrama().combo).toBe("Ctrl+Shift+A");
  });
});
