import { describe, expect, it } from "vitest";
import { detalleSello, nivelActual, NIVELES_ZOOM, resumenSello, selloDe, textoMensaje, textoZoom, zoomNominal } from "./reglas";

describe("zoom (BarraEstado.swift:39-45, 101)", () => {
  it("round(zoom*100)%", () => { expect([1, 0.254, 2, 0.1, 1.666].map(textoZoom)).toEqual(["100%", "25%", "200%", "10%", "167%"]); });
  it("nominal solo dentro de 0,005 de 1 (si no, oro)", () => {
    expect([1, 1.004, 0.996, 1.006, 0.5].map(zoomNominal)).toEqual([true, true, true, false, false]);
  });
  it("niveles del menu y marca del actual", () => {
    expect(NIVELES_ZOOM).toEqual([0.1, 0.25, 0.5, 1, 2, 4]);
    expect(NIVELES_ZOOM.filter((n) => nivelActual(1.002, n))).toEqual([1]);
  });
});

describe("sello de guardado (BarraEstado.swift:258-280)", () => {
  it("guardando se pinta como pendiente", () => { expect(["guardado", "pendiente", "guardando", "error"].map(selloDe)).toEqual(["guardado", "pendiente", "pendiente", "error"]); });
  it("rotulos exactos", () => {
    expect(resumenSello("guardado", false)).toBe("Guardado");
    expect(resumenSello("pendiente", false)).toBe("Guardando…");
    expect(resumenSello("guardado", true)).toBe("No se pudo guardar");
    expect(resumenSello("error", false)).toBe("No se pudo guardar");
  });
  it("el detalle va despues de ' · ' y solo si hay mensaje", () => {
    expect(detalleSello("pendiente", false, "sin guardar")).toBe("Guardando… · sin guardar");
    expect(detalleSello("guardado", false, "")).toBe("Guardado");
  });
  it("solo lectura antepone el candado en palabras, una sola vez, y no a un mensaje vacio", () => {
    expect(textoMensaje("guardado", true)).toBe("solo lectura · guardado");
    expect(textoMensaje("sin guardar (solo lectura)", true)).toBe("sin guardar (solo lectura)");
    expect(textoMensaje("", true)).toBe("");
    expect(textoMensaje("guardado", false)).toBe("guardado");
  });
});
