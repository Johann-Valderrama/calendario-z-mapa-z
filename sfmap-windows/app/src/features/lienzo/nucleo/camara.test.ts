import { describe, expect, it } from "vitest";
import { Camara, ZOOM_MAX, ZOOM_MIN } from "./camara";

const formulaMundo = (c: { x: number; y: number; zoom: number }, w: number, h: number, p: { x: number; y: number }) =>
  ({ x: (p.x - w / 2) / c.zoom + c.x, y: (p.y - h / 2) / c.zoom + c.y });

describe("camara contra la formula de A", () => {
  it("aMundo coincide con la formula literal", () => {
    const cam = new Camara({ x: 100, y: 50, zoom: 2 }, 800, 600);
    expect(cam.aMundo({ x: 400, y: 300 })).toEqual({ x: 100, y: 50 });
    expect(cam.aMundo({ x: 0, y: 0 })).toEqual({ x: -100, y: -100 });
    for (const p of [{ x: 13, y: 777 }, { x: 799, y: 1 }, { x: -50, y: 2000 }]) {
      const m = cam.aMundo(p), f = formulaMundo(cam.estado, 800, 600, p);
      expect(m.x).toBeCloseTo(f.x, 12);
      expect(m.y).toBeCloseTo(f.y, 12);
    }
  });

  it("ida y vuelta mundo <-> pantalla en varias camaras", () => {
    const casos = [
      { c: { x: 0, y: 0, zoom: 1 }, w: 1280, h: 800 },
      { c: { x: 3080, y: 2270, zoom: 0.22 }, w: 1280, h: 800 },
      { c: { x: -512.25, y: 99.5, zoom: 17.3 }, w: 333, h: 777 },
      { c: { x: 1e6, y: -1e6, zoom: 0.02 }, w: 1920, h: 1080 },
    ];
    for (const { c, w, h } of casos) {
      const cam = new Camara(c, w, h);
      for (const p of [{ x: 0, y: 0 }, { x: 123.4, y: 567.8 }, { x: w, y: h }]) {
        const vuelta = cam.aPantalla(cam.aMundo(p));
        expect(vuelta.x).toBeCloseTo(p.x, 6);
        expect(vuelta.y).toBeCloseTo(p.y, 6);
      }
      const m = { x: c.x + 42, y: c.y - 7 };
      const v = cam.aMundo(cam.aPantalla(m));
      expect(v.x).toBeCloseTo(m.x, 6);
      expect(v.y).toBeCloseTo(m.y, 6);
    }
  });

  it("zoomEn mantiene fijo el punto de mundo bajo el puntero (A-8.4)", () => {
    const cam = new Camara({ x: 250, y: -40, zoom: 0.8 }, 1000, 700);
    const puntero = { x: 913, y: 88 };
    const antes = cam.aMundo(puntero);
    for (const f of [1.1, 1 / 1.1, Math.exp(50 * 0.005), 3.7, 0.01]) {
      cam.zoomEn(puntero, f);
      const despues = cam.aMundo(puntero);
      expect(despues.x).toBeCloseTo(antes.x, 6);
      expect(despues.y).toBeCloseTo(antes.y, 6);
    }
  });

  it("zoom acotado a [0,02 ; 20] y el punto sigue fijo en el tope", () => {
    const cam = new Camara({ x: 0, y: 0, zoom: 1 }, 800, 600);
    const p = { x: 100, y: 100 };
    const antes = cam.aMundo(p);
    cam.zoomEn(p, 1000);
    expect(cam.zoom).toBe(ZOOM_MAX);
    expect(cam.aMundo(p).x).toBeCloseTo(antes.x, 6);
    cam.zoomEn(p, 1e-9);
    expect(cam.zoom).toBe(ZOOM_MIN);
    expect(cam.aMundo(p).y).toBeCloseTo(antes.y, 6);
    cam.poner({ zoom: 99 });
    expect(cam.zoom).toBe(ZOOM_MAX);
  });

  it("zoomA centra en el centro de la vista (A-8.5)", () => {
    const cam = new Camara({ x: 10, y: 20, zoom: 0.5 }, 800, 600);
    cam.zoomA(1);
    expect(cam.zoom).toBe(1);
    expect(cam.x).toBeCloseTo(10, 9);
    expect(cam.y).toBeCloseTo(20, 9);
  });

  it("moverPantalla: camara -= delta/zoom (A-7.3)", () => {
    const cam = new Camara({ x: 0, y: 0, zoom: 2 }, 800, 600);
    cam.moverPantalla(40, -20);
    expect(cam.estado).toEqual({ x: -20, y: 10, zoom: 2 });
  });

  it("encuadrar descuenta la UI y acota a 1,6 (A-8.6)", () => {
    const cam = new Camara({ x: 0, y: 0, zoom: 1 }, 1280, 800);
    const r = { x: 0, y: 0, width: 4000, height: 3000 };
    cam.encuadrar(r);
    const dispW = 1280 - 80 - 74, dispH = 800 - 80 - 60 - 62;
    const z = Math.min(dispW / 4000, dispH / 3000);
    expect(cam.zoom).toBeCloseTo(z, 12);
    expect(cam.x).toBeCloseTo(2000 - 37 / z, 9);
    expect(cam.y).toBeCloseTo(1500 - -1 / z, 9);
    cam.encuadrar({ x: 0, y: 0, width: 10, height: 10 });
    expect(cam.zoom).toBe(1.6);
  });

  it("rectMundo es la inversa de la vista", () => {
    const cam = new Camara({ x: 100, y: 100, zoom: 4 }, 400, 200);
    expect(cam.rectMundo()).toEqual({ x: 50, y: 75, width: 100, height: 50 });
    expect(cam.rectMundo(10)).toEqual({ x: 40, y: 65, width: 120, height: 70 });
  });
});
