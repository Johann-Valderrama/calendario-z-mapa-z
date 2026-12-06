import { describe, expect, it } from "vitest";
import { gruposDeAtajos } from "./filas";
import { guardarFondo, guardarMinimapa, guardarTema, leerFondo, leerMinimapa, leerTema } from "./preferencias";
import { alternado, SUBTITULO, temaEfectivo } from "./reglas";

const memoria = () => {
  const m = new Map<string, string>();
  return { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => void m.set(k, v), removeItem: (k: string) => void m.delete(k), m };
};

describe("preferencias del equipo (SPEC B-1.10)", () => {
  it("defaults: minimapa encendido, tema = seguir al sistema, fondo = puntos", () => {
    const a = memoria();
    expect([leerMinimapa(a), leerTema(a), leerFondo(a)]).toEqual([true, "sistema", "puntos"]);
  });
  it("persisten con las claves del original y se leen de vuelta", () => {
    const a = memoria();
    guardarMinimapa(false, a); guardarTema("oscuro", a); guardarFondo("cuadricula", a);
    expect([...a.m.entries()]).toEqual([["sfmap.minimapa", "false"], ["sfmap.tema", "oscuro"], ["sfmap.fondo", "cuadricula"]]);
    expect([leerMinimapa(a), leerTema(a), leerFondo(a)]).toEqual([false, "oscuro", "cuadricula"]);
  });
  it("elegir Sistema borra la clave (ausente = seguir al sistema); un valor raro cae al default", () => {
    const a = memoria();
    guardarTema("claro", a); guardarTema("sistema", a);
    expect(a.m.has("sfmap.tema")).toBe(false);
    a.setItem("sfmap.tema", "morado"); a.setItem("sfmap.fondo", "x");
    expect([leerTema(a), leerFondo(a)]).toEqual(["sistema", "puntos"]);
  });
  it("sin almacen no revienta", () => {
    const roto = { getItem: () => { throw new Error("no"); }, setItem: () => { throw new Error("no"); }, removeItem: () => { throw new Error("no"); } };
    expect(leerMinimapa(roto)).toBe(true);
    expect(() => guardarFondo("liso", roto)).not.toThrow();
  });
});

describe("tema (main.swift:1290-1316)", () => {
  it("Sistema sigue al SO; Claro y Oscuro ganan", () => {
    expect([temaEfectivo("sistema", true), temaEfectivo("sistema", false), temaEfectivo("claro", true), temaEfectivo("oscuro", false)])
      .toEqual(["oscuro", "claro", "claro", "oscuro"]);
  });
  it("T alterna claro <-> oscuro", () => { expect([alternado("claro"), alternado("oscuro")]).toEqual(["oscuro", "claro"]); });
});

describe("subtitulo de la biblioteca (Ajustes.swift:32)", () => {
  it("dice en este equipo, en Mac y en Windows (R9-EQ)", () => { expect(SUBTITULO).toBe("Biblioteca local · en este equipo"); });
});

describe("hoja de atajos", () => {
  const g = gruposDeAtajos([{ tecla: "v", nombre: "Seleccionar" }, { nombre: "Sin tecla" }, { tecla: "e", nombre: "Goma" }]);
  it("tiene los 6 grupos del original y las herramientas salen del registro, solo las que tienen tecla", () => {
    expect(g.map((x) => x.titulo)).toEqual(["Herramientas", "Moverse", "Seleccionar", "Goma", "Editar", "Lienzo"]);
    expect(g[0].filas).toEqual([{ tecla: "V", texto: "Seleccionar" }, { tecla: "E", texto: "Goma" }]);
  });
  it("ninguna fila usa el simbolo del Mac ni marcas ajenas", () => {
    const todo = JSON.stringify(g);
    expect(todo).not.toMatch(/[⌘⇧⌥]/);
  });
});
