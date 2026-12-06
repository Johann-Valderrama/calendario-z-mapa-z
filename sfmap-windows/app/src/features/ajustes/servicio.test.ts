import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { Lienzo } from "../lienzo";
import { temaDe, temaPorNombre } from "../tema";
import { Ajustes } from "./servicio";

const almacen = () => {
  const m = new Map<string, string>();
  return { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => void m.set(k, v), removeItem: (k: string) => void m.delete(k) };
};

const montar = (sistemaOscuro: boolean, mostrado: "claro" | "oscuro") => {
  vi.stubGlobal("localStorage", almacen());
  vi.stubGlobal("window", {});
  vi.stubGlobal("document", { documentElement: { style: {} }, body: { style: {} } });
  vi.stubGlobal("matchMedia", () => ({ matches: sistemaOscuro, addEventListener: () => undefined, removeEventListener: () => undefined }));
  const lienzo = {
    tema: undefined as unknown,
    ponerTema(t: unknown) { this.tema = t; },
    redibujar: () => undefined,
  };
  const ajustes = new Ajustes(lienzo as unknown as Lienzo);
  lienzo.ponerTema(temaPorNombre(mostrado));
  return { ajustes, lienzo };
};

describe("alternar tema parte del tema mostrado (main.swift:1292-1296)", () => {
  beforeEach(() => vi.unstubAllGlobals());
  afterEach(() => vi.unstubAllGlobals());

  it("--tema claro con el sistema en oscuro: alterna a oscuro", () => {
    const { ajustes, lienzo } = montar(true, "claro");
    ajustes.alternarTema();
    expect(temaDe(lienzo.tema).nombre).toBe("oscuro");
    expect(ajustes.modoTema).toBe("oscuro");
  });
  it("--tema oscuro con el sistema en claro: alterna a claro", () => {
    const { ajustes, lienzo } = montar(false, "oscuro");
    ajustes.alternarTema();
    expect(temaDe(lienzo.tema).nombre).toBe("claro");
    expect(ajustes.modoTema).toBe("claro");
  });
  it("sin --tema, el mostrado es el del sistema y alterna igual que antes", () => {
    const { ajustes, lienzo } = montar(true, "oscuro");
    ajustes.alternarTema();
    expect(temaDe(lienzo.tema).nombre).toBe("claro");
  });
});
