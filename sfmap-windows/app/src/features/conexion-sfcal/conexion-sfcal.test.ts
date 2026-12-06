import { describe, expect, it } from "vitest";
import { abrirApp, type Apertura } from ".";

function puertas() {
  const dichos: [string, boolean][] = [];
  const urls: string[] = [];
  return { dichos, urls, p: { abrirUrl: async (u: string) => { urls.push(u); }, decir: (t: string, e: boolean) => { dichos.push([t, e]); } } };
}
const con = (r: Apertura) => async () => r;

describe("abrir una app del kit (main.swift:776-799, contrato §8)", () => {
  it("encontrada: avisa que la abre", async () => {
    const x = puertas();
    await abrirApp("sfcal", "week", x.p, con({ estado: "abriendo", visible: "Calendario Z", motivo: null }));
    expect(x.dichos).toEqual([["abriendo Calendario Z…", false]]);
  });
  it("no instalada: lo dice en palabras simples, sin fallar", async () => {
    const x = puertas();
    await abrirApp("sfcal", "week", x.p, con({ estado: "no-encontrada", visible: "Calendario Z", motivo: null }));
    expect(x.dichos).toEqual([["⚠︎ no encuentro la app «Calendario Z» — ¿está instalada?", true]]);
  });
  it("todoist sin app abre su web", async () => {
    const x = puertas();
    await abrirApp("todoist", null, x.p, con({ estado: "no-encontrada", visible: "todoist", motivo: null }));
    expect(x.urls).toEqual(["https://app.todoist.com/app/today"]);
    expect(x.dichos).toEqual([["todoist no está instalada · abriendo su web", false]]);
  });
  it("un fallo al lanzar o del puente se dice con su motivo", async () => {
    const x = puertas();
    await abrirApp("sfcal", null, x.p, con({ estado: "fallo", visible: "sfcal", motivo: "acceso denegado" }));
    await abrirApp("sfcal", null, x.p, async () => { throw new Error("sin puente"); });
    expect(x.dichos).toEqual([["⚠︎ sfcal: acceso denegado", true], ["⚠︎ sfcal: sin puente", true]]);
  });
});
