import { afterEach, describe, expect, it, vi } from "vitest";
import { Camara, MARGENES_UI, type Lienzo, type SesionPagina } from "../lienzo";
import type { Elemento } from "../modelo";
import { activarCamaraRecordada } from "../menus/camara";
import { enfocar, puertasOrden } from "./app";

afterEach(() => vi.unstubAllGlobals());

const caja = { id: "e1", type: "shape", x: 100, y: 50, width: 200, height: 100 } as unknown as Elemento;

function armar(anchoPanel: string) {
  vi.stubGlobal("getComputedStyle", () => ({ getPropertyValue: () => anchoPanel }));
  const camara = new Camara({}, 1000, 700);
  const oyentes: Array<() => void> = [];
  const lienzo = {
    camara, contenedor: {}, elementos: [caja],
    porId: (id: string) => (id === "e1" ? caja : undefined),
    seleccion: { poner: () => undefined, limpiar: () => undefined },
    redibujar: () => undefined,
    on: (_n: string, f: () => void) => { oyentes.push(f); return () => undefined; },
  } as unknown as Lienzo;
  camara.alCambiar = () => oyentes.forEach((f) => f());
  return { lienzo, camara };
}

describe("enfocar como el original (Lienzo.swift:937-945, encuadrar con izq 74)", () => {
  it("con el panel lateral abierto encuadra igual que sin el, sin reservar su ancho", () => {
    const abierto = armar("300px");
    const cerrado = armar("0px");
    enfocar(abierto.lienzo, "e1");
    enfocar(cerrado.lienzo, "e1");
    expect(abierto.camara.estado).toEqual(cerrado.camara.estado);
    const esperado = new Camara({}, 1000, 700);
    esperado.encuadrar({ x: 100, y: 50, width: 200, height: 100 }, MARGENES_UI);
    expect(abierto.camara.estado).toEqual(esperado.estado);
  });
});

describe("zoom de la orden recuerda la camara (main.swift:1630)", () => {
  it("la puerta zoom deja la camara guardada bajo la pagina abierta", () => {
    vi.useFakeTimers();
    vi.stubGlobal("window", { addEventListener: () => undefined, removeEventListener: () => undefined });
    const { lienzo, camara } = armar("0px");
    const datos: Record<string, string> = {};
    const sesion = { id: "p1", nombre: "P", ponerCamaraInicial: () => undefined } as unknown as SesionPagina;
    const quitar = activarCamaraRecordada(lienzo, sesion, { getItem: (k) => datos[k] ?? null, setItem: (k, v) => { datos[k] = v; } });
    puertasOrden(lienzo, sesion, { id: undefined }).zoom(2);
    vi.advanceTimersByTime(500);
    expect(JSON.parse(datos["sfmap.camara.p1"]!)[2]).toBe(2);
    expect(camara.zoom).toBe(2);
    quitar();
    vi.useRealTimers();
  });
});
