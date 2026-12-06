import { describe, expect, test } from "vitest";
import { FUNDIDO_CURVA, FUNDIDO_PROPIEDAD, fundirCambios, tomarVistazo } from "./fundir";

interface Animacion { claves: Record<string, number>[]; opciones: { duration: number; easing: string }; onfinish: (() => void) | null }

class Falso {
  className = "";
  dataset: Record<string, string> = {};
  attrs = new Set<string>();
  hijos: Falso[] = [];
  animaciones: Animacion[] = [];
  ownerDocument = { createElement: () => new Falso() };
  constructor(public clase = "") { this.className = clase; }
  hasAttribute(n: string) { return this.attrs.has(n); }
  setAttribute(n: string) { this.attrs.add(n); }
  append(...h: Falso[]) { this.hijos.push(...h); }
  remove() { this.quitado = true; }
  quitado = false;
  cloneNode() { const c = new Falso(this.className); c.dataset = { ...this.dataset }; return c; }
  querySelector(sel: string) { return this.hijos.find((h) => `.${h.className}` === sel) ?? null; }
  animate(claves: Record<string, number>[], opciones: { duration: number; easing: string }) {
    const a: Animacion = { claves, opciones, onfinish: null };
    this.animaciones.push(a);
    return a;
  }
}

const bloque = (id: string, compacto: boolean) => {
  const b = new Falso("rj-bloque");
  b.dataset.evento = id;
  b.dataset.diaIdx = "0";
  if (compacto) b.attrs.add("data-compacto");
  b.hijos.push(new Falso("rj-texto"));
  return b;
};
const rejilla = (...bs: Falso[]) => ({ querySelectorAll: () => bs }) as never;

describe("fundir (A-3.6)", () => {
  test("solo se funden los bloques que cambian de variante, con opacity 0.12 s ease-out", () => {
    const antes = tomarVistazo(rejilla(bloque("a", true), bloque("b", false), bloque("c", true)));
    const a = bloque("a", false);
    const b = bloque("b", false);
    const c = bloque("c", true);
    const nuevo = bloque("d", true);
    const n = fundirCambios(rejilla(a, b, c, nuevo), antes, 120);
    expect(n).toBe(1);
    const entrada = a.querySelector(".rj-texto") as unknown as Falso;
    expect(entrada.animaciones).toHaveLength(1);
    expect(entrada.animaciones[0].claves).toEqual([{ [FUNDIDO_PROPIEDAD]: 0 }, { [FUNDIDO_PROPIEDAD]: 1 }]);
    expect(entrada.animaciones[0].opciones).toEqual({ duration: 120, easing: FUNDIDO_CURVA });
    expect([FUNDIDO_PROPIEDAD, FUNDIDO_CURVA]).toEqual(["opacity", "ease-out"]);
    for (const q of [b, c, nuevo]) expect((q.hijos[0] as Falso).animaciones).toHaveLength(0);
  });

  test("el contenido viejo sale con la misma duración y curva, conserva su variante y se quita al terminar", () => {
    const antes = tomarVistazo(rejilla(bloque("a", true)));
    const a = bloque("a", false);
    fundirCambios(rejilla(a), antes, 120);
    const saliente = a.hijos[1];
    expect(saliente.className).toBe("rj-saliente");
    expect(saliente.attrs.has("data-compacto")).toBe(true);
    expect(saliente.animaciones[0].claves).toEqual([{ opacity: 1 }, { opacity: 0 }]);
    expect(saliente.animaciones[0].opciones).toEqual({ duration: 120, easing: "ease-out" });
    saliente.animaciones[0].onfinish?.();
    expect(saliente.quitado).toBe(true);
  });
});
