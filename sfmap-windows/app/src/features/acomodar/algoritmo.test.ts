import { describe, expect, it } from "vitest";
import { el, type Elemento } from "../modelo";
import { acomodar, rangoTopologico, redondear, seOfrece } from "./index";
import { mensajeAcomodo } from "./index";


const fig = (id: string, x: number, y: number, w = 100, h = 50, extra: object = {}): Elemento =>
  ({ id, type: "shape", x, y, width: w, height: h, zIndex: 0, ...extra }) as Elemento;
const con = (id: string, a: string, b: string): Elemento => ({ id, type: "connector", fromId: a, toId: b, zIndex: 0 }) as Elemento;
const pos = (els: readonly Elemento[], id: string) => {
  const e = els.find((x) => el.id(x) === id) as Elemento;
  return [el.x(e), el.y(e)];
};
const todos = (...ids: string[]) => new Set(ids);

describe("acomodar: layout por capas", () => {
  it("cadena A→B→C en LR: rangos 0,1,2, separacion 90, centro de masa conservado", () => {
    const els = [fig("A", 0, 0), fig("B", 500, 300), fig("C", 50, 700), con("c1", "A", "B"), con("c2", "B", "C")];
    const r = acomodar(els, todos("A", "B", "C"));
    expect(pos(r.elementos, "A")).toEqual([60, 350]);
    expect(pos(r.elementos, "B")).toEqual([250, 350]);
    expect(pos(r.elementos, "C")).toEqual([440, 350]);
    expect(r.movidos).toBe(3);
    expect(r.bloqueados).toBe(0);
    expect(acomodar(r.elementos, todos("A", "B", "C")).movidos).toBe(0);
  });

  it("orden dentro del rango por baricentro de los vecinos (evita el cruce)", () => {
    const els = [fig("P", 0, 475), fig("Q", 0, 75), fig("R", 400, 75), fig("S", 400, 475), con("1", "P", "R"), con("2", "Q", "S")];
    const r = acomodar(els, todos("P", "Q", "R", "S"));
    expect(pos(r.elementos, "P")).toEqual([105, 227]);
    expect(pos(r.elementos, "Q")).toEqual([105, 323]);
    expect(pos(r.elementos, "S")).toEqual([295, 227]);
    expect(pos(r.elementos, "R")).toEqual([295, 323]);
  });

  it("una caja angosta se CENTRA dentro de su rango", () => {
    const r = acomodar([fig("A", 0, 0, 200), fig("B", 0, 200)], todos("A", "B"));
    expect(pos(r.elementos, "A")).toEqual([0, 52]);
    expect(pos(r.elementos, "B")).toEqual([50, 148]);
  });

  it("TB: el avance es vertical y el grosor del rango es el alto", () => {
    const els = [fig("A", 0, 0), fig("B", 0, 300, 200, 80), con("c", "A", "B")];
    const r = acomodar(els, todos("A", "B"), "TB");
    expect(pos(r.elementos, "A")).toEqual([0, 80]);
    expect(pos(r.elementos, "B")).toEqual([0, 220]);
  });
});

describe("acomodar: huella visual", () => {
  it("el pie que cuelga por debajo se reserva en la separacion y en el centro de masa", () => {
    const a = fig("A", 0, 0, 100, 50, { text: [{ x: 0, y: 50, width: 100, height: 30 }] });
    const r = acomodar([a, fig("B", 300, 300), con("c", "A", "B")], todos("A", "B"));
    expect(pos(r.elementos, "A")).toEqual([55, 135]);
    expect(pos(r.elementos, "B")).toEqual([245, 135]);
  });

  it("si la huella sobresale por arriba se descuenta el desfase caja-huella", () => {
    const a = fig("A", 100, 100, 100, 50, { text: [{ x: 0, y: -20, width: 100, height: 20 }] });
    const r = acomodar([a, fig("B", 400, 100), con("c", "A", "B")], todos("A", "B"));
    expect(pos(r.elementos, "A")).toEqual([155, 110]);
    expect(pos(r.elementos, "B")).toEqual([345, 90]);
  });
});

describe("acomodar: lo que NO hace", () => {
  it("no mueve lo bloqueado, lo cuenta, y la flecha que toca un bloqueado no cuenta como arista", () => {
    const els = [fig("A", 0, 0), fig("B", 200, 200, 100, 50, { locked: true }), fig("C", 400, 500), con("1", "A", "B"), con("2", "B", "C")];
    const r = acomodar(els, todos("A", "B", "C"));
    expect(pos(r.elementos, "A")).toEqual([200, 202]);
    expect(pos(r.elementos, "C")).toEqual([200, 298]);
    expect(pos(r.elementos, "B")).toEqual([200, 200]);
    expect(r.movidos).toBe(2);
    expect(r.bloqueados).toBe(1);
  });

  it("con menos de dos nodos libres devuelve LA MISMA lista (no hay paso de deshacer) y cuenta los bloqueados", () => {
    const els = [fig("A", 0, 0), fig("B", 300, 0, 100, 50, { locked: true })];
    const r = acomodar(els, todos("A", "B"));
    expect(r.elementos).toBe(els);
    expect(r.movidos).toBe(0);
    expect(r.bloqueados).toBe(1);
  });

  it("no toca lo no seleccionado y una flecha hacia afuera no influye", () => {
    const els = [fig("A", 0, 0), fig("B", 0, 200), fig("C", 500, 500), con("1", "B", "C")];
    const r = acomodar(els, todos("A", "B"));
    expect(pos(r.elementos, "C")).toEqual([500, 500]);
    expect(pos(r.elementos, "A")[0]).toBe(pos(r.elementos, "B")[0]);
  });

  it("un conector seleccionado no es nodo (y no cuenta como bloqueado)", () => {
    const els = [fig("A", 0, 0), fig("B", 300, 0), { ...con("c", "A", "B"), locked: true } as Elemento];
    const r = acomodar(els, todos("A", "B", "c"));
    expect(r.bloqueados).toBe(0);
    expect(r.movidos).toBeGreaterThan(0);
  });
});

describe("rangoTopologico", () => {
  it("camino mas largo: un nodo con dos caminos va tras el mas largo", () => {
    const r = rangoTopologico(["A", "B", "C"], [["A", "B"], ["B", "C"], ["A", "C"]]);
    expect([r.get("A"), r.get("B"), r.get("C")]).toEqual([0, 1, 2]);
  });

  it("un ciclo cuelga nada: arranca por el primero y la arista de cierre empuja al primero detras (quirk del original)", () => {
    const r = rangoTopologico(["A", "B", "C"], [["A", "B"], ["B", "C"], ["C", "A"]]);
    expect([r.get("A"), r.get("B"), r.get("C")]).toEqual([3, 1, 2]);
  });

  it("lo que queda fuera por un ciclo interno se coloca detras de sus predecesores", () => {
    const r = rangoTopologico(["R", "X", "Y"], [["R", "X"], ["X", "Y"], ["Y", "X"]]);
    expect([r.get("R"), r.get("X"), r.get("Y")]).toEqual([0, 1, 2]);
  });
});

describe("piezas sueltas", () => {
  it("redondear como Swift .rounded(): el .5 se aleja de cero y nunca devuelve -0", () => {
    expect(redondear(2.5)).toBe(3);
    expect(redondear(-2.5)).toBe(-3);
    expect(redondear(-0.4)).toBe(0);
    expect(redondear(1.49)).toBe(1);
  });

  it("se ofrece con >= 2 nodos, contando los bloqueados; conectores y lineas no cuentan", () => {
    expect(seOfrece([fig("A", 0, 0)])).toBe(false);
    expect(seOfrece([fig("A", 0, 0), fig("B", 0, 0, 1, 1, { locked: true })])).toBe(true);
    expect(seOfrece([fig("A", 0, 0), con("c", "A", "A"), { id: "i", type: "ink" } as Elemento])).toBe(false);
  });

  it("el mensaje, singular y plural (main.swift:1044-1046)", () => {
    expect(mensajeAcomodo(3, 0)).toBe("acomodadas 3");
    expect(mensajeAcomodo(2, 1)).toBe("acomodadas 2 · 1 bloqueada");
    expect(mensajeAcomodo(0, 2)).toBe("acomodadas 0 · 2 bloqueadas");
  });
});
