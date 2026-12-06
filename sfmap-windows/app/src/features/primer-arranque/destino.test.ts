import { describe, expect, it } from "vitest";
import { elegirDestino } from "./destino";

const ids = ["a", "b", "c"];
describe("elegirDestino (main.swift:1363-1372, cambiado por E9)", () => {
  it("la pedida gana a todo y el panel la sigue", () => {
    expect(elegirDestino({ ids, pedida: "c", recordada: "a" })).toEqual({ id: "c", seguirEspacio: true });
  });
  it("la recordada gana a la primera y el panel queda en la portada", () => {
    expect(elegirDestino({ ids, recordada: "c" })).toEqual({ id: "c", seguirEspacio: false });
  });
  it("sin nada valido abre la primera", () => {
    expect(elegirDestino({ ids, recordada: "borrada", pedida: "x" })).toEqual({ id: "a", seguirEspacio: false });
  });
  it("la sembrada gana a la recordada y el panel la sigue (main.swift:1370-1378)", () => {
    expect(elegirDestino({ ids, sembrada: "b", recordada: "c" })).toEqual({ id: "b", seguirEspacio: true });
  });
  it("la pedida gana a la sembrada", () => {
    expect(elegirDestino({ ids, pedida: "c", sembrada: "b", recordada: "a" })).toEqual({ id: "c", seguirEspacio: true });
  });
  it("una sembrada que ya no esta cae a la recordada, sin seguir el espacio", () => {
    expect(elegirDestino({ ids, sembrada: "borrada", recordada: "c" })).toEqual({ id: "c", seguirEspacio: false });
    expect(elegirDestino({ ids, sembrada: null })).toEqual({ id: "a", seguirEspacio: false });
  });
  it("biblioteca vacia: nada que abrir (E9: no se siembra ninguna plantilla)", () => {
    expect(elegirDestino({ ids: [] })).toEqual({ id: null, seguirEspacio: false });
    expect(elegirDestino({ ids: [], pedida: "x", recordada: "y" })).toEqual({ id: null, seguirEspacio: false });
  });
});
