import { beforeEach, describe, expect, it, vi } from "vitest";
import type { Lienzo, SesionPagina } from "../lienzo";
import type { Elemento } from "../modelo";

const abiertos: Array<{ md: string; nombre: string; origen: string }> = [];
const panel = { activos: true, abrirContenido: (md: string, nombre: string, origen: string) => { abiertos.push({ md, nombre, origen }); return true; } };

vi.mock("../panel-documento", () => ({ panelDocumentoDe: () => panel }));
vi.mock("../enlaces", () => ({ alSoltarQuieto: () => () => undefined }));

const { abrirFicha, activarFichaSistema } = await import("./index");

const nodo = (extra: Record<string, unknown>) => ({ id: "n1", type: "shape", x: 0, y: 0, width: 10, height: 10, ...extra }) as unknown as Elemento;
const lienzo = { elementos: [] } as unknown as Lienzo;

vi.stubGlobal("window", { addEventListener: () => undefined, removeEventListener: () => undefined });

beforeEach(() => { abiertos.length = 0; panel.activos = true; });

describe("abrirFicha como el original (main.swift:830-837)", () => {
  it("abre aunque el elemento no traiga relation, evidence ni decision", () => {
    expect(abrirFicha(lienzo, nodo({ name: "Caja" }))).toBe(true);
    expect(abiertos[0]?.nombre).toBe("Caja");
  });
  it("el titulo cae a la etiqueta y despues a Evidencia y decisión, sin buscar el id", () => {
    abrirFicha(lienzo, nodo({}));
    expect(abiertos[0]?.nombre).toBe("Evidencia y decisión");
  });
  it("el origen es la pagina abierta, o Lienzo sin pagina", () => {
    const quitar = activarFichaSistema(lienzo, { id: "p1", nombre: "Mapa uno" } as SesionPagina);
    abrirFicha(lienzo, nodo({ name: "A" }));
    expect(abiertos[0]?.origen).toBe("Mapa uno · n1");
    quitar();
    const quitar2 = activarFichaSistema(lienzo, { id: null, nombre: "" } as unknown as SesionPagina);
    abrirFicha(lienzo, nodo({ name: "A" }));
    expect(abiertos[1]?.origen).toBe("Lienzo · n1");
    quitar2();
  });
  it("con los documentos desactivados no abre", () => {
    panel.activos = false;
    expect(abrirFicha(lienzo, nodo({ name: "A" }))).toBe(false);
    expect(abiertos).toHaveLength(0);
  });
});
