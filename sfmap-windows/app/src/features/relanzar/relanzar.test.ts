import { describe, expect, it } from "vitest";
import { recargarORelanzar, type Puertas } from "./relanzar";

function puertas(hay: boolean, relanza: boolean, dia: () => Promise<unknown> = async () => undefined) {
  const pasos: string[] = [];
  const p: Puertas = {
    hayVersionNueva: async () => { pasos.push("mirar"); return hay; },
    guardarAhora: async () => { pasos.push("guardar"); },
    relanzar: async () => { pasos.push("relanzar"); return relanza; },
    refrescarDia: () => { pasos.push("dia"); return dia(); },
    recargar: async () => { pasos.push("recargar"); },
  };
  return { p, pasos };
}

describe("recargar o relanzar", () => {
  it("con una version nueva guarda lo pendiente y relanza, sin refrescar ni recargar", async () => {
    const { p, pasos } = puertas(true, true);
    expect(await recargarORelanzar(p)).toBe(true);
    expect(pasos).toEqual(["mirar", "guardar", "relanzar"]);
  });

  it("sin version nueva refresca los widgets del dia y reabre el lienzo, y no guarda", async () => {
    const { p, pasos } = puertas(false, true);
    expect(await recargarORelanzar(p)).toBe(false);
    expect(pasos).toEqual(["mirar", "dia", "recargar"]);
  });

  it("si el relanzado falla, no deja a la persona sin refrescar ni recargar", async () => {
    const { p, pasos } = puertas(true, false);
    expect(await recargarORelanzar(p)).toBe(false);
    expect(pasos).toEqual(["mirar", "guardar", "relanzar", "dia", "recargar"]);
  });

  it("el refresco del dia no hace esperar al lienzo ni lo tumba si falla", async () => {
    const { p, pasos } = puertas(false, false, () => new Promise(() => undefined));
    expect(await recargarORelanzar(p)).toBe(false);
    expect(pasos).toEqual(["mirar", "dia", "recargar"]);
    const roto = puertas(false, false, () => Promise.reject(new Error("sin red")));
    expect(await recargarORelanzar(roto.p)).toBe(false);
    expect(roto.pasos).toEqual(["mirar", "dia", "recargar"]);
  });
});
