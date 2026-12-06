import { describe, expect, it } from "vitest";
import { ESCENAS as DEL_E2E, comparar, normalizar, salidaDe } from "./salida.mjs";
import { ESCENAS, escenaPedida } from "./index";
import { Cuenta, dbl, ponerSumidero } from "./traza";

const SWITCH_ORIGINAL = [
  "rail", "ajustes", "tinta", "figura", "barra", "puerto", "puerto-medio", "surtido", "paginas", "espacios", "oscuro", "claro",
  "nota", "conectar-medio", "diagonal", "flechas", "prueba", "sonda-tinta", "goma", "opsroom", "centro-de-mando", "barra-panel",
];

describe("escenas (SPEC D-1.1, A-1.19)", () => {
  it("son las 22 del switch de Escenas.correr, en su orden, y el E2E usa la misma lista", () => {
    expect([...ESCENAS]).toEqual(SWITCH_ORIGINAL);
    expect(DEL_E2E).toEqual(SWITCH_ORIGINAL);
  });

  it("--escena llega por __sfmapArgs.escena", () => {
    expect(escenaPedida({ escena: "goma" })).toBe("goma");
    expect(escenaPedida({})).toBeNull();
    expect(escenaPedida({ escena: "" })).toBeNull();
    expect(escenaPedida(undefined)).toBeNull();
  });

  it("los numeros salen como el Double de Swift", () => {
    expect(dbl(20)).toBe("20.0");
    expect(dbl(1.05)).toBe("1.05");
    expect(dbl(-4)).toBe("-4.0");
  });

  it("la cuenta cierra con el formato del original", () => {
    const lineas: string[] = [];
    ponerSumidero((l) => lineas.push(l));
    const k = new Cuenta();
    k.exigir("uno", true);
    k.exigir("dos", false);
    ponerSumidero(null);
    expect(lineas).toEqual(["[sfmap] ✔ uno", "[sfmap] ✘ dos"]);
    expect(k.cierre("OPSROOM")).toBe("OPSROOM 1/2 pasos · 1 FALLOS");
  });

  it("la tolerancia enmascara ids, tiempos y rutas, y no cuenta las sondas de una escena a medias", () => {
    expect(normalizar("gesto=conectando(de: shape-mf3k2a9-x1, puerto: e, movio: true)")).toBe("gesto=conectando(de: <id>, puerto: e, movio: true)");
    expect(normalizar("SONDA_TINTA volcado C:\\tmp\\trazo-sfmap.json · 31209 bytes · 600 puntos")).toBe("SONDA_TINTA volcado trazo-sfmap.json · # bytes · 600 puntos");
    expect(normalizar("CENTRO_MANDO fotograma CON widgets · p50=1.11 p95=1.17 ms")).toBe("CENTRO_MANDO fotograma CON widgets · p50=# p95=# ms");
    const texto = ["[sfmap] arranque", "[sfmap] escena: prueba", "[sfmap] sonda +4s · a", "[sfmap] ✔ x", "[sfmap] sonda +6s · b"].join("\n");
    expect(salidaDe(texto, "prueba")).toEqual(["escena: prueba", "✔ x", "sonda +6s · b"]);
    expect(comparar(["a"], ["a"]).igual).toBe(true);
    expect(comparar(["a"], ["b"]).igual).toBe(false);
    expect(comparar(["a"], null).igual).toBe(false);
  });
});
