import { describe, expect, it } from "vitest";
import { factorPellizco } from "../camara/pasos";
import { Camara } from "./camara";
import { casa, clasificarRueda, deltaPellizcoMac, factorRueda, normalizarPresion, parsearCombo, type EventoTecla } from "./entrada";

const tecla = (key: string, code: string, m: Partial<EventoTecla["mods"]> = {}): EventoTecla => ({
  tipo: "bajar", tecla: key, codigo: code, mods: { ctrl: false, shift: false, alt: false, meta: false, ...m },
  repetida: false, enCampo: false, original: null,
});
const casaAlguno = (combo: string, ev: EventoTecla) => casa(parsearCombo(combo), ev, false) || casa(parsearCombo(combo), ev, true);

describe("presion normalizada (sonda 0f: mouse da 0.5 y a veces 0 en un move)", () => {
  it("un 0 con boton pulsado toma la presion anterior", () => {
    expect(normalizarPresion(0.5, 1, null)).toBe(0.5);
    expect(normalizarPresion(0, 1, 0.5)).toBe(0.5);
    expect(normalizarPresion(0, 1, null)).toBe(0.5);
    expect(normalizarPresion(0.31, 1, 0.5)).toBe(0.31);
    expect(normalizarPresion(NaN, 1, 0.2)).toBe(0.2);
    expect(normalizarPresion(0.5, 0, 0.5)).toBe(0);
  });
});

describe("combos con Ctrl por ⌘", () => {
  it("Ctrl+Shift+Z y letras sin distinguir mayusculas", () => {
    expect(casaAlguno("Ctrl+Shift+Z", tecla("Z", "KeyZ", { ctrl: true, shift: true }))).toBe(true);
    expect(casaAlguno("Ctrl+Z", tecla("Z", "KeyZ", { ctrl: true, shift: true }))).toBe(false);
    expect(casaAlguno("v", tecla("V", "KeyV", { shift: false }))).toBe(true);
  });
  it("Shift+1 casa aunque la tecla llegue como '!' (duda A-2.13)", () => {
    expect(casa(parsearCombo("Shift+1"), tecla("!", "Digit1", { shift: true }), false)).toBe(false);
    expect(casa(parsearCombo("Shift+1"), tecla("!", "Digit1", { shift: true }), true)).toBe(true);
  });
  it("Ctrl++ casa por tecla; en distribucion latina la misma tecla fisica es BracketRight", () => {
    const latina = tecla("+", "BracketRight", { ctrl: true });
    expect(casa(parsearCombo("Ctrl++"), latina, false)).toBe(true);
    expect(casa(parsearCombo("Ctrl+]"), latina, false)).toBe(false);
    expect(casa(parsearCombo("Ctrl+Shift+="), tecla("+", "Equal", { ctrl: true, shift: true }), true)).toBe(true);
  });
  it("Espacio, Escape y comodin", () => {
    expect(casaAlguno("Space", tecla(" ", "Space"))).toBe(true);
    expect(casaAlguno("Esc", tecla("Escape", "Escape"))).toBe(true);
    expect(casa(parsearCombo("*"), tecla("q", "KeyQ", { ctrl: true }), false)).toBe(true);
  });
});

describe("rueda vs Ctrl+rueda vs pellizco (A-8.1 a 8.3)", () => {
  it("clasifica", () => {
    expect(clasificarRueda(false, false, 100)).toBe("panear");
    expect(clasificarRueda(true, true, 3.2)).toBe("zoom");
    expect(clasificarRueda(true, false, 3.2)).toBe("pellizco");
    expect(clasificarRueda(true, false, -100)).toBe("zoom");
  });
  it("Ctrl+rueda: exp(clamp(-dy,-50,50)*0.005); arriba acerca", () => {
    expect(factorRueda("zoom", -100)).toBeCloseTo(Math.exp(0.25), 12);
    expect(factorRueda("zoom", 20)).toBeCloseTo(Math.exp(-0.1), 12);
    expect(factorRueda("panear", 20)).toBe(1);
    expect(factorRueda("pellizco", -10)).toBeGreaterThan(1);
  });
});

describe("pellizco de trackpad en Mac: 1 + magnification (A-8.3, Lienzo.swift:835-839)", () => {
  const banco = (): number[] => {
    const ida = Math.pow(0.5, 1 / 60) - 1, vuelta = Math.pow(2, 1 / 60) - 1;
    return Array.from({ length: 12 }, (_, k) => Array<number>(60).fill(k % 2 === 0 ? ida : vuelta)).flat();
  };
  const variada = (): number[] => {
    let s = 20261205;
    const azar = () => ((s = (s * 1103515245 + 12345) % 2147483648) / 2147483648);
    return Array.from({ length: 400 }, (_, i) => (i < 200 ? 1 : -1) * (0.001 + 0.02 * azar()));
  };
  const puntero = { x: 310, y: 245 };
  const original = (ms: number[]) => {
    const c = new Camara({ x: 4000, y: 2500, zoom: 1 }, 1280, 800);
    for (const m of ms) c.zoomEn(puntero, 1 + m);
    return c;
  };
  const tauri = (ms: number[], convertir: (dy: number) => number) => {
    const c = new Camara({ x: 4000, y: 2500, zoom: 1 }, 1280, 800);
    for (const m of ms) c.zoomEn(puntero, factorPellizco(convertir(-100 * m)));
    return c;
  };

  for (const [nombre, ms] of [["banco (12 medios ciclos de 60, factor 0.5)", banco()], ["variada (400 eventos de 0.001 a 0.021)", variada()]] as const) {
    it(`${nombre}: mismo zoom final que el original (error <= 1 %) y el punto bajo el puntero quieto`, () => {
      const o = original(ms), t = tauri(ms, deltaPellizcoMac);
      expect(Math.abs(t.zoom / o.zoom - 1)).toBeLessThanOrEqual(0.01);
      expect(t.zoom).toBeCloseTo(o.zoom, 9);
      expect(t.aMundo(puntero).x).toBeCloseTo(o.aMundo(puntero).x, 6);
      expect(t.aMundo(puntero).y).toBeCloseTo(o.aMundo(puntero).y, 6);
    });
  }

  it("el factor de la camara y el del evento coinciden: 1 + magnification", () => {
    for (const m of [-0.3, -0.011486, 0.011619, 0.2]) {
      expect(factorPellizco(deltaPellizcoMac(-100 * m))).toBeCloseTo(1 + m, 12);
      expect(factorRueda("pellizco", deltaPellizcoMac(-100 * m))).toBeCloseTo(1 + m, 12);
    }
  });

  it("control: sin la conversion, el banco no vuelve al inicio (deriva > 1 %)", () => {
    const o = original(banco()), t = tauri(banco(), (dy) => dy);
    expect(Math.abs(o.zoom - 1)).toBeLessThan(1e-9);
    expect(Math.abs(t.zoom / o.zoom - 1)).toBeGreaterThan(0.01);
  });
});
