import { describe, expect, it } from "vitest";
import { FOTO_ALTO, FOTO_ANCHO, marcoDe, TOPE_LADO } from "./index";

describe("foto y export", () => {
  it("la foto es de 1600 por 1000 y el export topa en 12000 por lado", () => {
    expect([FOTO_ANCHO, FOTO_ALTO, TOPE_LADO]).toEqual([1600, 1000, 12000]);
  });

  it("--marco pide exactamente cuatro numeros", () => {
    expect(marcoDe("10,20,300,400")).toEqual({ x: 10, y: 20, width: 300, height: 400 });
    expect(marcoDe("-5.5,0,1,1")).toEqual({ x: -5.5, y: 0, width: 1, height: 1 });
    expect(marcoDe("1,2,3")).toBeNull();
    expect(marcoDe("a,b,c,d")).toBeNull();
    expect(marcoDe(undefined)).toBeNull();
  });
});
