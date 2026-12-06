import { describe, expect, it } from "vitest";
import { PASO_TECLADO, acotarEscala, factorDeRueda, leerEscala, ordenDeTecla } from "./modelo";

const rueda = (deltaY: number, ctrlKey = true, metaKey = false, deltaMode = 0) => ({ ctrlKey, metaKey, deltaY, deltaMode });

describe("factor de la rueda sobre el cromo (main.swift:208-239)", () => {
  it("sin Ctrl ni ⌘ no es zoom: la rueda sigue siendo de quien la reciba", () => {
    expect(factorDeRueda(rueda(-120, false), false, false, 800)).toBeNull();
    expect(factorDeRueda(rueda(-120, false, true), false, false, 800)).toBeNull();
  });

  it("Ctrl+rueda de raton: exp(clamp(-dy, -50, 50) * 0.005); arriba acerca", () => {
    expect(factorDeRueda(rueda(-100), true, false, 800)).toBeCloseTo(Math.exp(0.25), 10);
    expect(factorDeRueda(rueda(100), true, false, 800)).toBeCloseTo(Math.exp(-0.25), 10);
    expect(factorDeRueda(rueda(-10), true, false, 800)).toBeCloseTo(Math.exp(0.05), 10);
  });

  it("pellizco de Chromium (Ctrl sintetico, dy fraccionario): exp(-dy / 100)", () => {
    expect(factorDeRueda(rueda(-10.5), false, false, 800)).toBeCloseTo(Math.exp(0.105), 10);
  });

  it("pellizco de WKWebView: dy = -100 * magnification da exactamente 1 + magnification", () => {
    for (const magnificacion of [0.05, -0.05, 0.2, -0.3]) {
      expect(factorDeRueda(rueda(-100 * magnificacion, true, false), false, true, 800)).toBeCloseTo(1 + magnificacion, 10);
    }
  });

  it("en Mac manda ⌘ (zoom de rueda) y Ctrl solo es el pellizco sintetico", () => {
    expect(factorDeRueda(rueda(-5, false, true), false, true, 800)).toBeCloseTo(Math.exp(0.025), 10);
    expect(factorDeRueda(rueda(-5, true, false), false, true, 800)).toBeCloseTo(1.05, 10);
  });

  it("las lineas (deltaMode 1) pesan 16 px", () => {
    expect(factorDeRueda(rueda(-3, true, false, 1), true, false, 800)).toBeCloseTo(Math.exp(0.24), 10);
  });
});

describe("teclado sobre el cromo (Lienzo.swift:2331-2336, main.swift:1239-1245)", () => {
  it("= y + acercan 1,1; - y _ alejan 1/1,1; 0 reinicia", () => {
    expect(ordenDeTecla("=", true)).toEqual({ factor: PASO_TECLADO });
    expect(ordenDeTecla("+", true)).toEqual({ factor: PASO_TECLADO });
    expect(ordenDeTecla("-", true)).toEqual({ factor: 1 / PASO_TECLADO });
    expect(ordenDeTecla("_", true)).toEqual({ factor: 1 / PASO_TECLADO });
    expect(ordenDeTecla("0", true)).toEqual({ reiniciar: true });
  });

  it("sin Ctrl o ⌘, o con otra tecla, no es de la escala", () => {
    expect(ordenDeTecla("=", false)).toBeNull();
    expect(ordenDeTecla("0", false)).toBeNull();
    expect(ordenDeTecla("a", true)).toBeNull();
  });
});

describe("escala guardada (Estilo.swift:30; main.swift:63-66)", () => {
  const con = (v: string | null) => ({ getItem: () => v });

  it("se acota a [0,7 ; 1,6]", () => {
    expect(acotarEscala(0.1)).toBe(0.7);
    expect(acotarEscala(9)).toBe(1.6);
    expect(acotarEscala(1.25)).toBe(1.25);
  });

  it("sin dato, con basura o con cero vale 1; con un valor fuera de rango se acota", () => {
    expect(leerEscala(null)).toBe(1);
    expect(leerEscala(con(null))).toBe(1);
    expect(leerEscala(con("abc"))).toBe(1);
    expect(leerEscala(con("0"))).toBe(1);
    expect(leerEscala(con("-2"))).toBe(1);
    expect(leerEscala(con("1.3"))).toBe(1.3);
    expect(leerEscala(con("5"))).toBe(1.6);
    expect(leerEscala(con("0.2"))).toBe(0.7);
  });
});
