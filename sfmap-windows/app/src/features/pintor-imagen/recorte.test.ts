import { describe, expect, it } from "vitest";
import type { Elemento } from "../modelo";
import { recorteDe, recorteEnPixeles } from "./recorte";

const e = (crop: unknown) => ({ id: "i", type: "image", crop }) as unknown as Elemento;

describe("recorte de imagen (Recorte.swift)", () => {
  it("sin crop o con w/h no positivos = imagen entera", () => {
    const entera = { x: 0, y: 0, w: 1, h: 1 };
    expect(recorteDe(e(undefined))).toEqual(entera);
    expect(recorteDe(e({ x: 0.2, y: 0.2, w: 0, h: 0.5 }))).toEqual(entera);
    expect(recorteDe(e([1, 2]))).toEqual(entera);
  });
  it("x e y faltantes valen 0", () => {
    expect(recorteDe(e({ w: 0.5, h: 1 }))).toEqual({ x: 0, y: 0, w: 0.5, h: 1 });
  });
  it("el recorte entero no pide rect de pixeles", () => {
    expect(recorteEnPixeles({ x: 0, y: 0, w: 1, h: 1 }, 100, 50)).toBeNull();
  });
  it("redondea origen y tamano por separado y se acota a la imagen", () => {
    expect(recorteEnPixeles({ x: 0.5, y: 0.5, w: 0.5, h: 0.5 }, 100, 50)).toEqual({ x: 50, y: 25, w: 50, h: 25 });
    expect(recorteEnPixeles({ x: 0.333, y: 0, w: 0.5, h: 1 }, 100, 50)).toEqual({ x: 33, y: 0, w: 50, h: 50 });
    expect(recorteEnPixeles({ x: 0.8, y: 0, w: 0.5, h: 1 }, 100, 50)).toEqual({ x: 80, y: 0, w: 20, h: 50 });
  });
  it("un recorte fuera de la imagen no recorta (cropping(to:) devuelve nil)", () => {
    expect(recorteEnPixeles({ x: 1.5, y: 0, w: 0.2, h: 1 }, 100, 50)).toBeNull();
  });
  it("un lado de menos de medio pixel pide al menos 1", () => {
    expect(recorteEnPixeles({ x: 0.1, y: 0.1, w: 0.001, h: 0.001 }, 100, 50)).toEqual({ x: 10, y: 5, w: 1, h: 1 });
  });
});
