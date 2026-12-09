import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { parsearCombo } from "../lienzo";
import { leerArgumentos } from "./argumentos";
import { escribirCamara, leerCamara, type Almacen } from "./camara";
import { eventoDeCombo, rotuloDeCombo } from "./combos";
import { entradasDe, GRUPOS } from "./entradas";

const memoria = (): Almacen & { datos: Record<string, string> } => {
  const datos: Record<string, string> = {};
  return { datos, getItem: (k) => datos[k] ?? null, setItem: (k, v) => { datos[k] = v; } };
};

describe("combos del menu", () => {
  it("el evento lleva la tecla, el code y los modificadores", () => {
    expect(eventoDeCombo("Ctrl+N")).toMatchObject({ key: "n", code: "KeyN", ctrlKey: true, shiftKey: false });
    expect(eventoDeCombo("Ctrl+Shift+N")).toMatchObject({ key: "n", code: "KeyN", ctrlKey: true, shiftKey: true });
    expect(eventoDeCombo("Shift+1")).toMatchObject({ key: "1", code: "Digit1", ctrlKey: false, shiftKey: true });
    expect(eventoDeCombo("Ctrl+,")).toMatchObject({ key: ",", code: "Comma" });
    expect(eventoDeCombo("Ctrl+/")).toMatchObject({ key: "/", code: "Slash" });
    expect(eventoDeCombo("Ctrl+Shift+]")).toMatchObject({ key: "]", code: "BracketRight", shiftKey: true });
  });
  it("los rotulos usan Mayús, nunca ⌘", () => {
    expect(rotuloDeCombo("Ctrl+Shift+Z")).toBe("Ctrl+Mayús+Z");
    expect(rotuloDeCombo("Ctrl+S")).toBe("Ctrl+S");
    expect(rotuloDeCombo("Ctrl+PageDown")).toBe("Ctrl+AvPág");
    expect(rotuloDeCombo("Ctrl+PageUp")).toBe("Ctrl+RePág");
  });
});

describe("entradas del menu (SPEC A-2.1 a 2.16)", () => {
  const todas = entradasDe();
  it("estan las 25 entradas NUCLEO del original, sin repetir id", () => {
    expect(todas.map((e) => e.id)).toEqual([
      "lienzo-nuevo", "carpeta-nueva", "guardar", "recargar", "importar", "descargar-lienzo", "descargar-plantilla", "exportar-png", "salir",
      "deshacer", "rehacer", "cortar", "copiar", "pegar", "seleccionar-todo", "al-frente", "adelante", "atras", "al-fondo",
      "tamano-real", "encuadrar", "tema", "lienzos", "lienzo-siguiente", "lienzo-anterior", "atajos", "acerca", "ajustes",
    ]);
    expect(new Set(todas.map((e) => e.id)).size).toBe(todas.length);
  });
  it("Salir esta a la vista en Archivo (1c) y en Mac la barra la deja solo en el menu de la app", () => {
    expect(GRUPOS.find((g) => g.id === "archivo")?.entradas.some((e) => e !== "---" && e.id === "salir")).toBe(true);
    expect(GRUPOS.find((g) => g.id === "app")?.entradas.some((e) => e !== "---" && e.id === "salir")).toBe(false);
  });
  it("cada entrada tiene una tecla registrada o una accion propia, nunca ninguna", () => {
    for (const e of todas) expect(Boolean(e.combo) !== Boolean(e.especial), e.id).toBe(true);
  });
  it("todo combo se entiende y el rotulo no menciona la tecla del Mac", () => {
    for (const e of todas.filter((x) => x.combo)) {
      const c = parsearCombo(e.combo as string);
      expect(c.ctrl || c.shift, e.id).toBe(true);
      expect(rotuloDeCombo(e.combo as string)).not.toMatch(/⌘|Cmd/);
    }
  });
  it("cuatro menus, como el original", () => {
    expect(GRUPOS.map((g) => g.titulo)).toEqual(["Archivo", "Edición", "Vista", "Mapa Z"]);
  });
});

describe("argumentos que deja Rust", () => {
  it("valida lo que llega; basura o nada = sin pedido", () => {
    expect(leerArgumentos(undefined)).toEqual({ tema: null, pagina: null, cli: null });
    expect(leerArgumentos({ tema: "oscuro", pagina: "abc", cli: null })).toEqual({ tema: "oscuro", pagina: "abc", cli: null });
    expect(leerArgumentos({ tema: "rosa", pagina: 7, cli: { modo: "raro" } })).toEqual({ tema: null, pagina: null, cli: null });
    expect(leerArgumentos({ cli: { modo: "importar", archivo: "a.sfmap" } }).cli).toEqual({ modo: "importar", archivo: "a.sfmap" });
    expect(leerArgumentos({ cli: { modo: "importar" } }).cli).toBeNull();
    expect(leerArgumentos({ cli: { modo: "exportar", id: "i", salida: "s.sfmap", plantilla: true } }).cli)
      .toEqual({ modo: "exportar", id: "i", salida: "s.sfmap", plantilla: true });
  });
});

describe("camara recordada (main.swift:855-873)", () => {
  it("ida y vuelta con la clave y la forma del original", () => {
    const a = memoria();
    escribirCamara("p1", { x: 10, y: -20, zoom: 1.5 }, a);
    expect(a.datos["sfmap.camara.p1"]).toBe("[10,-20,1.5]");
    expect(leerCamara("p1", a)).toEqual({ x: 10, y: -20, zoom: 1.5 });
    expect(leerCamara("otra", a)).toBeNull();
    expect(leerCamara(null, a)).toBeNull();
  });
  it("lo que no sirve se ignora: tres numeros, zoom > 0", () => {
    const a = memoria();
    for (const malo of ["[1,2]", "[1,2,0]", "[1,2,-3]", '[1,"2",3]', "no json", "{}", "[1,2,3,4]", "[1,2,null]"]) {
      a.datos["sfmap.camara.p"] = malo;
      expect(leerCamara("p", a), malo).toBeNull();
    }
  });
  it("sin almacenamiento no falla", () => {
    expect(leerCamara("p", null)).toBeNull();
    expect(() => escribirCamara("p", { x: 0, y: 0, zoom: 1 }, { getItem: () => null, setItem: () => { throw new Error("lleno"); } })).not.toThrow();
  });
});

describe("hoja publica de las entradas", () => {
  const importesDe = (archivo: string) =>
    [...readFileSync(join(import.meta.dirname, archivo), "utf8").matchAll(/from\s+"([^"]+)"/g)].map((m) => m[1]);
  it("la hoja no importa nada de otra feature y los datos solo la marca", () => {
    expect(importesDe("entradas-publicas.ts")).toEqual(["./entradas"]);
    expect(importesDe("entradas.ts")).toEqual(["../marca"]);
  });
  it("la hoja da las mismas entradas que los datos", async () => {
    const hoja = await import("./entradas-publicas");
    expect(hoja.GRUPOS).toBe(GRUPOS);
  });
});
