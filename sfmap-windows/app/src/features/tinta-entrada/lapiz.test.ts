import { describe, expect, it } from "vitest";
import { normalizarInclinacion, normalizarPresion, type Muestra } from "../lienzo";
import { entraMuestra, puntoDeMuestra } from "../herramientas";
import { caminoTinta, type PuntoTinta } from "../tinta";
import { DE_TINTA, pasoDeTecla, TECLAS_TABLETA } from "./reglas";

const deLapiz = (x: number, y: number, pressure: number, tiltX: number, tiltY: number, tiempo: number): Muestra => ({
  pantalla: { x, y }, mundo: { x, y }, presion: normalizarPresion(pressure, 1, null), inclinacion: normalizarInclinacion("pen", tiltX, tiltY), tiempo,
});

describe("del PointerEvent del lapiz al punto guardado (A-7.16, C-1.13)", () => {
  it("presion a 4 decimales, x,y a 2, t desde el pulsar a 1, inclinacion = tilt/60 SIN invertir", () => {
    const q = puntoDeMuestra(deLapiz(10.126, 20.874, 0.33333, 36, -12, 1007.14), 1000);
    expect(q).toEqual({ x: 10.13, y: 20.87, p: 0.3333, ix: 0.6, iy: -0.2, t: 7.1 });
  });
  it("tiltY positivo = lapiz recostado hacia abajo de la pantalla = iy positivo (el mismo signo, sin giro)", () => {
    expect(puntoDeMuestra(deLapiz(0, 0, 0.5, 0, 30, 0), 0).iy).toBe(0.5);
    expect(puntoDeMuestra(deLapiz(0, 0, 0.5, 30, 0, 0), 0).ix).toBe(0.5);
  });
  it("el tope es 60 grados (A: clamp(tilt/60, -1, 1))", () => {
    const q = puntoDeMuestra(deLapiz(0, 0, 0.5, 90, -90, 0), 0);
    expect([q.ix, q.iy]).toEqual([1, -1]);
  });
  it("con raton no hay inclinacion: se guarda 0,0 (y el modelo la omite)", () => {
    const m: Muestra = { pantalla: { x: 1, y: 1 }, mundo: { x: 1, y: 1 }, presion: 0.5, inclinacion: normalizarInclinacion("mouse", 10, 10), tiempo: 5 };
    expect(puntoDeMuestra(m, 0)).toMatchObject({ ix: 0, iy: 0, p: 0.5 });
  });
  it("inclinar al lado contrario cambia el contorno: el signo importa (la plumilla gira con (ix,iy))", () => {
    const traza = (iy: number): PuntoTinta[] => Array.from({ length: 30 }, (_, i) => ({ x: 20 + i * 4, y: 20 + i * 4, p: 0.4, ix: 0.6, iy, t: i * 8 }));
    const a = caminoTinta(traza(0.6), { grosor: 6, marcador: false })!, b = caminoTinta(traza(-0.6), { grosor: 6, marcador: false })!;
    const desv = Math.max(...a.map((e, i) => Math.max(...e.slice(1).map((v, k) => Math.abs((v as number) - (b[i][k + 1] as number))))));
    expect(desv).toBeGreaterThan(0.5);
  });
});

describe("las muestras pegadas no entran (A-7.17)", () => {
  const q = (x: number, y: number, p: number): PuntoTinta => ({ x, y, p, ix: 0, iy: 0, t: 0 });
  it("<0,3 de distancia y <0,02 de presion se descartan; si la presion cambia de verdad, entra", () => {
    expect(entraMuestra(q(0.1, 0.1, 0.51), q(0, 0, 0.5))).toBe(false);
    expect(entraMuestra(q(0.1, 0.1, 0.55), q(0, 0, 0.5))).toBe(true);
    expect(entraMuestra(q(1, 0, 0.5), q(0, 0, 0.5))).toBe(true);
  });
});

describe("atajos de grosor y de tableta (A-6.22, A-6.23)", () => {
  it("] y . suben; [ y , bajan; el resto no es del grosor", () => {
    expect(["]", ".", "[", ",", "a", "Dead", "´"].map(pasoDeTecla)).toEqual([1, 1, -1, -1, 0, 0, 0]);
  });
  it("Ctrl+P lapiz, Ctrl+M marcador, Ctrl+E goma (esta ultima por encima de Exportar PNG y solo con lapiz)", () => {
    expect(TECLAS_TABLETA.map((t) => [t.combo, t.herramienta])).toEqual([["Ctrl+P", "pen"], ["Ctrl+M", "highlighter"], ["Ctrl+E", "eraser"]]);
    expect(TECLAS_TABLETA.find((t) => t.combo === "Ctrl+E")).toMatchObject({ prioridad: 710, conLapiz: true });
    expect(TECLAS_TABLETA.filter((t) => t.combo !== "Ctrl+E").every((t) => t.prioridad === 120 && !t.conLapiz)).toBe(true);
  });
  it("el grosor se aplica a lapiz, marcador y goma", () => expect([...DE_TINTA].sort()).toEqual(["eraser", "highlighter", "pen"]));
});
