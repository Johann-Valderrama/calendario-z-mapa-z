import { afterEach, describe, expect, it } from "vitest";
import type { Lienzo, SesionPagina } from "../lienzo";
import { elegirVentana, forzarVentana, ventanaElegida } from "../sensores";
import { elegirVistaCalendario, forzarVistaCalendario, vistaCalendarioElegida } from "../widgets-dia";
import { leerLineaComandos } from "./argumentos";
import { activarLineaComandos } from ".";

describe("lo que deja Rust en __sfmapArgs (SPEC A-1.11, 1.12, 1.16, 1.17)", () => {
  it("sin Rust o con basura no hay nada pedido", () => {
    const nada = { lateral: false, centrar: null, vista: null, ventana: null, utileria: null };
    expect(leerLineaComandos(undefined)).toEqual(nada);
    expect(leerLineaComandos(null)).toEqual(nada);
    expect(leerLineaComandos("x")).toEqual(nada);
    expect(leerLineaComandos({ lateral: "si", centrar: "", vista: "anio", ventana: 3, utileria: "x" })).toEqual(nada);
  });

  it("--lateral y --centrar", () => {
    const r = leerLineaComandos({ lateral: true, centrar: "el-7" });
    expect(r.lateral).toBe(true);
    expect(r.centrar).toBe("el-7");
  });

  it("--vista y --ventana solo con los valores del original", () => {
    expect(leerLineaComandos({ vista: "cuatro", ventana: "trimestre" })).toMatchObject({ vista: "cuatro", ventana: "trimestre" });
    expect(leerLineaComandos({ vista: "trimestre", ventana: "cuatro" })).toMatchObject({ vista: null, ventana: null });
  });

  it("la utileria llega con su modo y solo con valores de texto", () => {
    const r = leerLineaComandos({ utileria: { modo: "foto", valores: { id: "a", salida: "f.png", raro: 3 } } });
    expect(r.utileria).toEqual({ modo: "foto", valores: { id: "a", salida: "f.png" } });
    expect(leerLineaComandos({ utileria: { modo: "", valores: {} } }).utileria).toBeNull();
    expect(leerLineaComandos({ utileria: { modo: "piel" } }).utileria).toBeNull();
  });
});

describe("activarLineaComandos aplica --vista y --ventana (main.swift:2237-2251)", () => {
  const g = globalThis as { __sfmapArgs?: unknown };
  afterEach(() => { forzarVentana(null); forzarVistaCalendario(null); delete g.__sfmapArgs; });

  it("--ventana y --vista fuerzan lo suyo sin tocar la preferencia guardada", () => {
    elegirVentana("semana");
    elegirVistaCalendario("semana");
    g.__sfmapArgs = { vista: "mes", ventana: "trimestre" };
    activarLineaComandos({} as Lienzo, { id: null } as unknown as SesionPagina, () => undefined)();
    expect([ventanaElegida(), vistaCalendarioElegida()]).toEqual(["trimestre", "mes"]);
    forzarVentana(null);
    forzarVistaCalendario(null);
    expect([ventanaElegida(), vistaCalendarioElegida()]).toEqual(["semana", "semana"]);
  });

  it("sin --ventana manda la preferencia", () => {
    elegirVentana("mes");
    g.__sfmapArgs = { vista: "dia" };
    activarLineaComandos({} as Lienzo, { id: null } as unknown as SesionPagina, () => undefined)();
    expect(ventanaElegida()).toBe("mes");
    elegirVentana("semana");
  });
});
