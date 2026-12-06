import { describe, expect, it } from "vitest";
import {
  ALTO, cajasEspectro, colorEn, hex, hsvARgb, leer, matiz, puntoDe, Recientes, rgba, rgbAHsv, TOPE_RECIENTES, zona, type Almacen,
} from "./espectro";

const memoria = (): Almacen & { datos: Map<string, string> } => {
  const datos = new Map<string, string>();
  return { datos, getItem: (k) => datos.get(k) ?? null, setItem: (k, v) => void datos.set(k, v), removeItem: (k) => void datos.delete(k) };
};

describe("formato y lectura (Espectro.swift:155-171, 219-225)", () => {
  it("hex #rrggbb y rgba con alfa de 2 decimales", () => {
    expect(hex({ r: 255, g: 0, b: 128 })).toBe("#ff0080");
    expect(rgba({ r: 255, g: 224, b: 80 }, 0.55)).toBe("rgba(255,224,80,0.55)");
  });
  it("acepta #abc, #aabbcc, sin almohadilla y rgba(...); rechaza lo demas", () => {
    expect(leer("#abc")).toEqual({ r: 170, g: 187, b: 204 });
    expect(leer("aabbcc")).toEqual({ r: 170, g: 187, b: 204 });
    expect(leer("  #AABBCC ")).toEqual({ r: 170, g: 187, b: 204 });
    expect(leer("rgba(10,20,30,.5)")).toEqual({ r: 10, g: 20, b: 30 });
    expect(leer("")).toBeNull();
    expect(leer("rojo")).toBeNull();
    expect(leer("#12")).toBeNull();
  });
  it("hsv <-> rgb ida y vuelta", () => {
    for (const c of [{ r: 229, g: 72, b: 77 }, { r: 38, g: 167, b: 105 }, { r: 58, g: 111, b: 240 }]) {
      const { h, s, v } = rgbAHsv(c);
      const r = hsvARgb(h, s, v);
      expect(Math.abs(r.r - c.r) + Math.abs(r.g - c.g) + Math.abs(r.b - c.b)).toBeLessThan(0.01);
    }
  });
});

describe("el espectro", () => {
  const { cuadro, tono } = cajasEspectro(0, 100, 174);
  it("geometria: aire 10, cuadro 80, hueco 6, barra 14 (suman ALTO)", () => {
    expect(cuadro).toEqual({ x: 0, y: 110, w: 174, h: 80 });
    expect(tono).toEqual({ x: 0, y: 196, w: 174, h: 14 });
    expect(ALTO).toBe(110);
  });
  it("un gris no tiene tono: usa el 0.75 por defecto", () => {
    expect(matiz({ r: 128, g: 128, b: 128 })).toBe(0.75);
    expect(matiz({ r: 229, g: 72, b: 77 })).toBeCloseTo(rgbAHsv({ r: 229, g: 72, b: 77 }).h, 6);
  });
  it("el punto del color: x = saturacion, y = 1 - brillo", () => {
    const p = puntoDe({ r: 255, g: 0, b: 0 }, cuadro);
    expect(p.x).toBeCloseTo(174);
    expect(p.y).toBeCloseTo(110);
  });
  it("zona: cuadro +-3, barra +-5 en vertical; fuera = ninguna", () => {
    expect(zona(10, 112, cuadro, tono)).toBe("cuadro");
    expect(zona(-3, 192, cuadro, tono)).toBe("cuadro");
    expect(zona(-4, 150, cuadro, tono)).toBeNull();
    expect(zona(10, 203, cuadro, tono)).toBe("tono");
    expect(zona(10, 214, cuadro, tono)).toBe("tono");
    expect(zona(10, 215, cuadro, tono)).toBeNull();
  });
  it("arrastrar el TONO conserva saturacion y brillo; sin color parte de puntoNuevo", () => {
    const base = { r: 100, g: 60, b: 200 };
    const hsv0 = rgbAHsv(base);
    const hsv1 = rgbAHsv(colorEn(87, 203, "tono", cuadro, tono, base, true));
    expect(hsv1.s).toBeCloseTo(hsv0.s, 2);
    expect(hsv1.v).toBeCloseTo(hsv0.v, 2);
    const nuevo = rgbAHsv(colorEn(87, 203, "tono", cuadro, tono, { r: 0, g: 0, b: 0 }, false, { x: 0.3, y: 0 }));
    expect(nuevo.s).toBeCloseTo(0.3, 2);
    expect(nuevo.v).toBeCloseTo(1, 2);
  });
  it("en el CUADRO el tono es el de la base y los ejes son saturacion/brillo, acotados", () => {
    const base = { r: 229, g: 72, b: 77 };
    const arribaDer = rgbAHsv(colorEn(500, -50, "cuadro", cuadro, tono, base, true));
    expect(arribaDer.s).toBeCloseTo(1);
    expect(arribaDer.v).toBeCloseTo(1);
    expect(colorEn(10, 900, "cuadro", cuadro, tono, base, true)).toEqual({ r: 0, g: 0, b: 0 });
  });
});

describe("colores recientes (Espectro.swift:257-285)", () => {
  it("se guardan por ambito con la clave recientes.<ambito>; el repetido sube al primero; tope 6", () => {
    const a = memoria();
    const r = new Recientes(a);
    expect(r.lista("relleno")).toEqual([]);
    for (const c of ["#111111", "#222222", "#333333", "#444444", "#555555", "#666666", "#777777"]) r.recordar(c, "relleno");
    expect(r.lista("relleno")).toHaveLength(TOPE_RECIENTES);
    expect(r.lista("relleno")[0]).toBe("#777777");
    r.recordar("#444444", "relleno");
    expect(r.lista("relleno")[0]).toBe("#444444");
    expect(r.lista("relleno").filter((c) => c === "#444444")).toHaveLength(1);
    expect(a.datos.has("recientes.relleno")).toBe(true);
  });
  it("cada panel recuerda lo suyo", () => {
    const r = new Recientes(memoria());
    r.recordar("#ff0000", "texto");
    r.recordar("rgba(255,224,80,0.55)", "resaltar");
    expect(r.lista("texto")).toEqual(["#ff0000"]);
    expect(r.lista("resaltar")).toEqual(["rgba(255,224,80,0.55)"]);
    expect(r.lista("tinta")).toEqual([]);
  });
  it("no distingue mayusculas al detectar el repetido y tolera un almacen corrupto", () => {
    const a = memoria();
    const r = new Recientes(a);
    r.recordar("#ABCDEF", "contorno");
    r.recordar("#abcdef", "contorno");
    expect(r.lista("contorno")).toEqual(["#abcdef"]);
    a.setItem("recientes.contorno", "{no es json");
    expect(r.lista("contorno")).toEqual([]);
    r.olvidarTodo("contorno");
    expect(a.datos.has("recientes.contorno")).toBe(false);
  });
});
