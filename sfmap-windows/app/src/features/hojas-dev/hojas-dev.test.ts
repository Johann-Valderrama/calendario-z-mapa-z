import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { describe, expect, it, vi } from "vitest";
import { leerFixture, largoDe, marcoDe, monedero } from "./banco";
import { cajaDeCelda, interiorHoja, medidasHoja, NOMBRES_HOJA_ICONOS } from "./iconos";
import { ejecutarModo, ESCENAS_SIN_VENTANA, utileriaPedida } from "./modos";
import { elementosPiel } from "./piel";
import { resolverRuta, unir, type Aplicacion, type Entorno } from "./salida";

const escena = vi.hoisted(() => vi.fn());
vi.mock("../escenas", () => ({ correrEscenaSinVentana: escena }));

const sinApp = {} as Aplicacion;

const fixture = fileURLToPath(new URL("../../../../datos-ejemplo/trazos.json", import.meta.url));
const sinEntorno: Entorno = {
  cwd: async () => "C:\\t",
  temporal: async () => "C:\\tmp",
  leerTexto: async () => { throw new Error("no se lee"); },
  escribir: async () => { throw new Error("no se escribe"); },
};

describe("hoja de iconos", () => {
  it("lleva los 91 nombres del original, sin repetir y todos con trazos", () => {
    expect(NOMBRES_HOJA_ICONOS).toHaveLength(91);
    expect(new Set(NOMBRES_HOJA_ICONOS).size).toBe(91);
    for (const n of NOMBRES_HOJA_ICONOS) expect(interiorHoja(n).length, n).toBeGreaterThan(0);
  });

  it("mide 8 columnas de 76 y filas de 92", () => {
    expect(medidasHoja(91)).toEqual({ ancho: 608, alto: 1104, filas: 12 });
    expect(medidasHoja(8)).toEqual({ ancho: 608, alto: 92, filas: 1 });
  });

  it("centra la caja de 44 en la celda y la baja 24 bajo su fila", () => {
    expect(cajaDeCelda(0)).toEqual({ x: 16, y: 24, ancho: 44, alto: 44 });
    expect(cajaDeCelda(9)).toEqual({ x: 92, y: 116, ancho: 44, alto: 44 });
  });
});

describe("banco de trazos", () => {
  const casos = leerFixture(readFileSync(fixture, "utf8"));

  it("lee los 16 casos del fixture, con los valores por defecto del original", () => {
    expect(casos).toHaveLength(16);
    const sinNada = leerFixture(JSON.stringify({ casos: [{ trazos: [{ puntos: [{ x: 1, y: 2 }] }] }] }));
    expect(sinNada[0]).toMatchObject({ nombre: "?", grupo: "?", nota: "" });
    expect(sinNada[0].trazos[0]).toMatchObject({ x: 0, y: 0, grosor: 4, marcador: false });
    expect(sinNada[0].trazos[0].puntos[0]).toEqual({ x: 1, y: 2, p: 0.5, ix: 0, iy: 0, t: -1 });
    expect(leerFixture("no es json")).toEqual([]);
  });

  it("el largo de cada caso coincide con el del original", () => {
    const original = new Map([["real-firma", 916.0], ["real-presion-alta", 137.9], ["real-completo", 4144.7], ["sin-circulo", 438.6], ["plumilla-45", 256.9]]);
    for (const [nombre, largo] of original) {
      const c = casos.find((x) => x.nombre === nombre);
      expect(c, nombre).toBeDefined();
      expect(Number(largoDe(c!).toFixed(1)), nombre).toBe(largo);
    }
  });

  it("el marco deja margen y nunca baja de 20", () => {
    const c = casos.find((x) => x.nombre === "real-punto")!;
    const m = marcoDe(c);
    expect(m.ancho).toBeGreaterThanOrEqual(20);
    expect(m.alto).toBeGreaterThanOrEqual(20);
    expect(marcoDe({ nombre: "v", grupo: "", nota: "", trazos: [] })).toEqual({ minX: 0, minY: 0, ancho: 40, alto: 40 });
  });

  it("la moneda con semilla 7 reproduce la clave A/B del original", () => {
    const m = monedero(7n);
    const volteados = Array.from({ length: 16 }, () => (m() ? "T" : "F")).join("");
    expect(volteados).toBe("TTTTTFFTFTTFFTFT");
    const otra = monedero(8n);
    expect(Array.from({ length: 16 }, () => (otra() ? "T" : "F")).join("")).not.toBe(volteados);
  });
});

describe("piel didactica", () => {
  it("son las 9 piezas de la escena, con su id", () => {
    expect(elementosPiel().map((e) => e.id)).toEqual(["c1", "c2", "m1", "t1", "t2", "t3", "t4", "p1", "p2"]);
  });
});

describe("rutas de salida", () => {
  it("resuelve contra el directorio actual solo lo relativo", () => {
    expect(resolverRuta("C:\\trabajo", "hoja.png")).toBe("C:\\trabajo\\hoja.png");
    expect(resolverRuta("C:\\trabajo\\", ".\\a\\hoja.png")).toBe("C:\\trabajo\\a\\hoja.png");
    expect(resolverRuta("C:\\trabajo", "D:\\otro\\hoja.png")).toBe("D:\\otro\\hoja.png");
    expect(resolverRuta("/tmp/x", "hoja.png")).toBe("/tmp/x/hoja.png");
    expect(resolverRuta("/tmp/x", "/abs/hoja.png")).toBe("/abs/hoja.png");
    expect(unir("C:\\tmp\\", "a.png")).toBe("C:\\tmp\\a.png");
  });
});

describe("despacho de los modos de utileria", () => {
  it("toma el modo y los valores que dejo Rust, y descarta lo que no es de esta unidad", () => {
    expect(utileriaPedida({ utileria: { modo: "iconos", valores: { salida: "i.png", raro: 3 } } })).toEqual({ modo: "iconos", valores: { salida: "i.png" } });
    expect(utileriaPedida({ utileria: { modo: "medir", valores: {} } })).toBeNull();
    expect(utileriaPedida({ utileria: { modo: "sonda-dia", valores: {} } })?.modo).toBe("sonda-dia");
    expect(utileriaPedida({})).toBeNull();
    expect(utileriaPedida(undefined)).toBeNull();
    for (const m of ESCENAS_SIN_VENTANA) expect(utileriaPedida({ utileria: { modo: m, valores: {} } })?.modo).toBe(m);
  });

  it("una escena sin ventana imprime sus lineas por stderr y sale con el codigo de la escena", async () => {
    escena.mockResolvedValueOnce({ codigo: 0, lineas: ["[sfmap] BARRA_PANEL 3/3 pasos · TODO VERDE"] });
    const verde = await ejecutarModo({ modo: "barra-panel", valores: {} }, sinApp, sinEntorno);
    expect(verde).toEqual({ codigo: 0, lineas: [], errores: ["[sfmap] BARRA_PANEL 3/3 pasos · TODO VERDE"] });
    escena.mockResolvedValueOnce({ codigo: 1, lineas: ["[sfmap] CENTRO_MANDO 1 FALLOS"] });
    const roja = await ejecutarModo({ modo: "centro-de-mando", valores: {} }, sinApp, sinEntorno);
    expect(roja.codigo).toBe(1);
    expect(escena).toHaveBeenLastCalledWith("centro-de-mando", { ponerCasillas: expect.any(Function), cargarDia: expect.any(Function) });
  });

  it("una escena que revienta sale con codigo 1 y su linea ERROR", async () => {
    escena.mockRejectedValueOnce(new Error("sin lienzo"));
    const r = await ejecutarModo({ modo: "barra-panel", valores: {} }, sinApp, sinEntorno);
    expect(r.codigo).toBe(1);
    expect(r.lineas[0]).toBe("BARRA_PANEL_ERROR sin lienzo");
  });

  it("--hoja-doc sin ruta de documento sale con codigo 1 y HOJADOC_ERROR, sin tocar el disco ni la pagina", async () => {
    const r = await ejecutarModo({ modo: "hoja-doc", valores: {} }, sinApp, sinEntorno);
    expect(r.codigo).toBe(1);
    expect(r.lineas[0]).toMatch(/^HOJADOC_ERROR falta la ruta/);
  });

  it("un fallo del modo sale con codigo 1 y su linea ERROR", async () => {
    const r = await ejecutarModo({ modo: "banco", valores: { fixture: "C:\\no-existe.json" } }, sinApp, sinEntorno);
    expect(r.codigo).toBe(1);
    expect(r.lineas[0]).toMatch(/^BANCO_ERROR sin casos en /);
  });
});
