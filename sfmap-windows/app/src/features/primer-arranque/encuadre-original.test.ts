import { afterEach, describe, expect, it, vi } from "vitest";
import { Camara, MARGENES_UI, type Lienzo, type SesionPagina } from "../lienzo";

vi.mock("../biblioteca", () => ({ listar: async () => ({ paginas: [] }) }));
vi.mock("../lateral", () => ({ lateralDe: () => null, leerUltima: () => null }));
vi.mock("./vacio", () => ({ activarVacio: () => undefined }));

import { activarPrimerArranque } from "./index";

afterEach(() => vi.unstubAllGlobals());

describe("encuadrar como el original (Lienzo.swift:924-934, izquierda fija de 74)", () => {
  it("con el panel lateral abierto Ctrl+1 encuadra igual que sin el", async () => {
    vi.stubGlobal("getComputedStyle", () => ({ getPropertyValue: () => "300px" }));
    const camara = new Camara({}, 1000, 700);
    const lienzo = { camara, contenedor: {} } as unknown as Lienzo;
    await activarPrimerArranque(lienzo, {} as SesionPagina);
    const caja = { x: 100, y: 50, width: 200, height: 100 };
    camara.encuadrar(caja);
    const esperado = new Camara({}, 1000, 700);
    esperado.encuadrar(caja, MARGENES_UI);
    expect(camara.estado).toEqual(esperado.estado);
  });
});
