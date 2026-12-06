import { describe, expect, test } from "vitest";
import { MODOS } from "../app";
import { appDePrueba } from "../app/pruebas";
import { activarBorrar } from "../borrar";
import { activarCromo } from "../cromo";
import { activarRejilla } from "../rejilla";
import { activarVistaVacia } from "../vista-vacia";
import { activarHojaAtajos } from "./index";
import { columnasPara, COLUMNAS, GRUPOS, idsListados, textoDeTeclas } from "./lista";

const AL_MONTAR = ["tarea:nueva", "editor:enter", "editor:escape", "tarea:enter", "tarea:escape"];

describe("contenido de la hoja", () => {
  test("hay 4 grupos, repartidos en 2 columnas, y cada fila tiene tecla y texto", () => {
    expect(GRUPOS.map((g) => g.titulo)).toEqual(["Vistas", "Navegación", "Crear y editar", "Ventana y apariencia"]);
    expect(COLUMNAS).toHaveLength(2);
    for (const g of GRUPOS) {
      expect(g.filas.length).toBeGreaterThan(0);
      for (const fila of g.filas) {
        expect(fila.texto.trim()).not.toBe("");
        expect(fila.teclas.length).toBeGreaterThan(0);
        for (const t of fila.teclas) expect(t.every((k) => k.trim() !== "")).toBe(true);
      }
    }
  });

  test("sin duplicados: ni ids de registro repetidos ni la misma tecla con el mismo texto", () => {
    const ids = idsListados();
    expect(new Set(ids).size).toBe(ids.length);
    const claves = GRUPOS.flatMap((g) => g.filas.map((fila) => `${textoDeTeclas(fila)}|${fila.texto}`));
    expect(new Set(claves).size).toBe(claves.length);
  });

  test("una fila por cada modo de MODOS, con la tecla de MODOS", () => {
    const vistas = GRUPOS[0].filas;
    for (const m of MODOS) {
      const fila = vistas.find((x) => x.ids.includes(`modo:${m.id}`));
      expect(fila, `modo ${m.id}`).toBeDefined();
      expect(fila?.teclas.some((t) => t.length === 1 && t[0].toLowerCase() === m.tecla.toLowerCase())).toBe(true);
    }
  });
});

describe("contra el registro de atajos real (sin desfase)", () => {
  test("cada id listado está registrado y todo atajo registrado está listado", async () => {
    const app = await appDePrueba();
    activarVistaVacia(app);
    activarRejilla(app);
    activarBorrar(app);
    activarCromo(app, { ventana: { minimizar() {}, alternarMaximizada() {}, salir() {} } });
    activarHojaAtajos(app);
    const registrados = new Set(app.atajos.ids());
    const listados = new Set(idsListados());
    const faltan = [...listados].filter((id) => !registrados.has(id) && !AL_MONTAR.includes(id));
    const sobran = [...registrados].filter((id) => !listados.has(id));
    expect(faltan, "ids listados que no existen").toEqual([]);
    expect(sobran, "atajos registrados que la hoja no lista").toEqual([]);
    for (const id of AL_MONTAR) expect(listados.has(id), id).toBe(true);
  });
});

describe("etiquetas por plataforma", () => {
  const todas = (p: "mac" | "windows") =>
    columnasPara(p).flatMap((c) => c.flatMap((g) => g.filas.map((fila) => ({ fila, texto: textoDeTeclas(fila, p) }))));

  test("Mac: símbolos ⌘ ⇧ y ninguna etiqueta Ctrl/Shift/Alt", () => {
    const filas = todas("mac");
    const textos = filas.map((x) => x.texto);
    expect(textos.join("\n")).not.toMatch(/Ctrl|Shift|Alt|Retroceso|Enter/);
    expect(textos).toEqual(expect.arrayContaining(["E o ⌘N", "T o ⌘⇧T", "⌘⇧B", "⌘M", "⌘Q", "⌘/", "⌘+ o ⌘=", "⌘−", "⌘0", "⌫", "↩"]));
    expect(columnasPara("mac").flat().flatMap((g) => g.filas.map((x) => x.texto)).join("\n")).toContain("Ampliar o restaurar");
    expect(filas.map((x) => x.fila.ids)).toEqual(todas("windows").map((x) => x.fila.ids));
  });

  test("Windows: Ctrl y ninguna ⌘", () => {
    const textos = todas("windows").map((x) => x.texto).join("\n");
    expect(textos).toContain("Ctrl+Shift+T");
    expect(textos).toContain("Retroceso");
    expect(textos).not.toMatch(/⌘|⇧|⌥/);
    expect(columnasPara("windows")).toBe(COLUMNAS);
  });
});
