import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { fijarModo } from "../nube";

let llamadas: unknown[][] = [];
let responder: (...a: unknown[]) => Promise<unknown> = async () => undefined;
vi.mock("@tauri-apps/api/core", () => ({
  invoke: (...a: unknown[]) => { llamadas.push(a); return responder(...a); },
}));

const api = await import("./api");

describe("biblioteca api", () => {
  beforeEach(() => { llamadas = []; });

  it("guardar manda el documento serializado y la version esperada con los nombres del comando Rust", async () => {
    responder = async () => 3;
    const v = await api.guardar("id-1", 2, { schemaVersion: 4, elements: [], regions: [1] });
    expect(v).toBe(3);
    expect(llamadas).toEqual([["biblioteca_guardar", {
      id: "id-1", versionEsperada: 2, documento: '{"elements":[],"regions":[1],"schemaVersion":4}',
    }]]);
  });

  it("abrir parsea el texto crudo del documento", async () => {
    responder = async () => ({ id: "a", nombre: "N", version: 1, documento: '{"schemaVersion":4,"elements":[],"x":{"y":1}}' });
    const p = await api.abrir("a");
    expect(p.documento).toEqual({ schemaVersion: 4, elements: [], x: { y: 1 } });
  });

  it("un error del Rust llega como ErrorBiblioteca con su codigo", async () => {
    responder = async () => { throw { codigo: "conflicto", mensaje: "El lienzo cambió" }; };
    const e = await api.guardar("a", 1, { schemaVersion: 4, elements: [] }).catch((x: unknown) => x);
    expect(e).toBeInstanceOf(api.ErrorBiblioteca);
    expect((e as InstanceType<typeof api.ErrorBiblioteca>).codigo).toBe("conflicto");
    expect((e as Error).message).toBe("El lienzo cambió");
  });
});

describe("biblioteca api segun el modo de la nube", () => {
  afterEach(() => fijarModo({ tipo: "local" }));

  it("en nube los comandos van al plugin nube y `rutas` sigue siendo local", async () => {
    fijarModo({ tipo: "nube", anfitrion: "falso.supabase.test" });
    llamadas = [];
    responder = async () => ({ paginas: [], carpetas: [] });
    await api.listar();
    await api.renombrarPagina("a", "N");
    await api.rutas();
    expect(llamadas.map((l) => l[0])).toEqual(["plugin:nube|listar", "plugin:nube|renombrar_pagina", "biblioteca_rutas"]);
  });

  it("con la nube a medias el error del Rust llega con su codigo y no se abre la local", async () => {
    fijarModo({ tipo: "incompleta", problema: "Completa MC_SUPABASE_URL" });
    llamadas = [];
    responder = async () => { throw { codigo: "nube_incompleta", mensaje: "Completa MC_SUPABASE_URL" }; };
    const e = await api.listar().catch((x: unknown) => x);
    expect((e as InstanceType<typeof api.ErrorBiblioteca>).codigo).toBe("nube_incompleta");
    expect(llamadas.map((l) => l[0])).toEqual(["plugin:nube|listar"]);
  });

  it("una llamada hecha antes de saber el modo espera a que se resuelva", async () => {
    let resolver: () => void = () => undefined;
    api.retenerLlamadasHasta(new Promise<void>((ok) => { resolver = ok; }));
    llamadas = [];
    responder = async () => ({ paginas: [], carpetas: [] });
    const pedida = api.listar();
    await new Promise((r) => setTimeout(r, 5));
    expect(llamadas).toEqual([]);
    fijarModo({ tipo: "nube", anfitrion: "falso.supabase.test" });
    resolver();
    await pedida;
    expect(llamadas.map((l) => l[0])).toEqual(["plugin:nube|listar"]);
  });
});
