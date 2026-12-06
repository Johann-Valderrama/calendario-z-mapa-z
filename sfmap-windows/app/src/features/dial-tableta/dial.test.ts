import { afterEach, describe, expect, it } from "vitest";
import { Camara, factorRueda, listarGestos, type EventoRueda, type Lienzo } from "../lienzo";
import { PRIORIDAD_PANEO } from "../lienzo/camara";
import { gestoDial } from "./gesto";
import { anotarPuntero, ultimoPunteroFueLapiz } from "./procedencia";
import { DOMINANCIA_X, MINIMO_X, PRIORIDAD_DIAL, decidir, pasoDeEje } from "./reglas";
import { activarDialTableta } from ".";

const rueda = (o: Partial<EventoRueda>) => ({ clase: "panear", dx: 0, dy: 0, factor: 1, pantalla: { x: 500, y: 300 }, ...o }) as EventoRueda;

function falso() {
  const camara = new Camara({ x: 100, y: 50, zoom: 2 }, 1000, 600);
  return { camara } as unknown as Lienzo;
}

describe("eje del dial (Lienzo.swift:771-774)", () => {
  it("umbral 1,5 veces y minimo 0,5 como el original", () => {
    expect(DOMINANCIA_X).toBe(1.5);
    expect(MINIMO_X).toBe(0.5);
  });
  it("deltaX dominante da un paso; el signo web es el contrario del de macOS", () => {
    expect(pasoDeEje(-100, 0)).toBe(1);
    expect(pasoDeEje(100, 0)).toBe(-1);
    expect(pasoDeEje(-16, 10)).toBe(1);
  });
  it("sin dominancia estricta, o con deltaX minimo, no hay paso", () => {
    expect(pasoDeEje(15, 10)).toBe(0);
    expect(pasoDeEje(0, -100)).toBe(0);
    expect(pasoDeEje(0.5, 0)).toBe(0);
    expect(pasoDeEje(0.6, 0)).toBe(-1);
  });
});

describe("decision por camino", () => {
  it("rueda que no viene del dial: nada (el gesto de camara panea o hace zoom como siempre)", () => {
    expect(decidir(rueda({ dy: -100 }), false)).toEqual({ tipo: "ninguna" });
    expect(decidir(rueda({ dx: -100 }), false)).toEqual({ tipo: "ninguna" });
  });
  it("dial vertical sin modificadores: zoom con el factor de Ctrl+rueda (Lienzo.swift:776-790)", () => {
    expect(decidir(rueda({ dy: -100 }), true)).toEqual({ tipo: "zoom", factor: factorRueda("zoom", -100) });
    expect(decidir(rueda({ dy: 30 }), true)).toEqual({ tipo: "zoom", factor: Math.exp(-30 * 0.005) });
  });
  it("dial horizontal: grosor, tambien con Ctrl (en el Swift la rama del grosor va antes que los modificadores)", () => {
    expect(decidir(rueda({ dx: -100 }), true)).toEqual({ tipo: "grosor", paso: 1 });
    expect(decidir(rueda({ clase: "zoom", dx: 100 }), true)).toEqual({ tipo: "grosor", paso: -1 });
  });
  it("dial vertical con Ctrl: lo deja a la camara, que hace el mismo zoom", () => {
    expect(decidir(rueda({ clase: "zoom", dy: -100 }), true)).toEqual({ tipo: "ninguna" });
  });
  it("el pellizco nunca es del dial, ni con deltaX dominante", () => {
    expect(decidir(rueda({ clase: "pellizco", dy: -5 }), true)).toEqual({ tipo: "ninguna" });
    expect(decidir(rueda({ clase: "pellizco", dx: -50, dy: 1 }), true)).toEqual({ tipo: "ninguna" });
  });
});

describe("gesto del dial", () => {
  it("prioridad por encima de la camara, para decidir antes que el paneo", () => {
    expect(PRIORIDAD_DIAL).toBeGreaterThan(PRIORIDAD_PANEO);
    expect(gestoDial().prioridad).toBe(PRIORIDAD_DIAL);
  });
  it("con el dial: deltaX ajusta el grosor por la interfaz de 2g y consume la rueda", () => {
    const pasos: number[] = [];
    const g = gestoDial({ esDial: () => true, ajustar: (_l, p) => pasos.push(p) });
    const l = falso();
    expect(g.rueda!(rueda({ dx: -100 }), l)).toBe(true);
    expect(g.rueda!(rueda({ dx: 100 }), l)).toBe(true);
    expect(pasos).toEqual([1, -1]);
    expect(l.camara.zoom).toBe(2);
  });
  it("con el dial: vertical hace zoom centrado en el puntero y no toca el grosor", () => {
    const pasos: number[] = [];
    const g = gestoDial({ esDial: () => true, ajustar: (_l, p) => pasos.push(p) });
    const l = falso();
    const antes = l.camara.aMundo({ x: 500, y: 300 });
    expect(g.rueda!(rueda({ dy: -100 }), l)).toBe(true);
    expect(l.camara.zoom).toBeCloseTo(2 * Math.exp(0.25), 12);
    const despues = l.camara.aMundo({ x: 500, y: 300 });
    expect(despues.x).toBeCloseTo(antes.x, 9);
    expect(despues.y).toBeCloseTo(antes.y, 9);
    expect(pasos).toEqual([]);
  });
  it("sin el dial no consume nada", () => {
    const g = gestoDial({ esDial: () => false, ajustar: () => { throw new Error("no"); } });
    const l = falso();
    expect(g.rueda!(rueda({ dx: -100 }), l)).toBe(false);
    expect(g.rueda!(rueda({ dy: -100 }), l)).toBe(false);
    expect(l.camara.zoom).toBe(2);
  });
});

describe("procedencia del dial", () => {
  afterEach(() => anotarPuntero("mouse"));
  it("el lapiz la marca; raton o dedo la quitan; un tipo desconocido no cambia nada", () => {
    anotarPuntero("pen");
    expect(ultimoPunteroFueLapiz()).toBe(true);
    anotarPuntero("");
    expect(ultimoPunteroFueLapiz()).toBe(true);
    anotarPuntero("mouse");
    expect(ultimoPunteroFueLapiz()).toBe(false);
    anotarPuntero("pen");
    anotarPuntero("touch");
    expect(ultimoPunteroFueLapiz()).toBe(false);
  });
});

describe("activacion", () => {
  it("registra el gesto y lo quita al desactivar", () => {
    const g = globalThis as { window?: unknown };
    const habia = g.window;
    g.window = { addEventListener() {}, removeEventListener() {} };
    try {
      const quitar = activarDialTableta(falso());
      expect(listarGestos().some((x) => x.id === "dial-tableta")).toBe(true);
      quitar();
      expect(listarGestos().some((x) => x.id === "dial-tableta")).toBe(false);
    } finally {
      g.window = habia;
    }
  });
});
