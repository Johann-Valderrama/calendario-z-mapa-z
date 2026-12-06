import { describe, expect, it, vi } from "vitest";
import type { Lienzo } from "../lienzo";

const { ponerAbierto, pedirApertura } = vi.hoisted(() => ({ ponerAbierto: vi.fn(), pedirApertura: vi.fn() }));
vi.mock("../lateral", () => ({ lateralDe: () => ({ ponerAbierto }) }));
vi.mock("../primer-arranque", () => ({ pedirApertura }));

import { pedirPaginaArgumento } from "./argumentos";

describe("pagina pedida por argumento (A-1.8, main.swift:1378-1382)", () => {
  it("la pide al arranque y deja el panel cerrado", () => {
    pedirPaginaArgumento({} as Lienzo, "abc");
    expect(pedirApertura).toHaveBeenCalledWith("abc");
    expect(ponerAbierto).toHaveBeenCalledWith(false);
  });
});
