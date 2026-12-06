import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { NOMBRE_APP } from ".";

const leer = (ruta: string): string => readFileSync(new URL(ruta, import.meta.url), "utf8");
const conf = (ruta: string): { productName: string } => JSON.parse(leer(ruta));
const marcas = JSON.parse(leer("./marcas.json")) as Record<"interna", { nombre: string }>;

describe("marca", () => {
  it("sin Vite queda la marca de marcas.json", () => {
    expect(NOMBRE_APP).toBe(marcas.interna.nombre);
  });
  it("el productName de la configuracion es el nombre de la marca", () => {
    expect(conf("../../../src-tauri/tauri.conf.json").productName).toBe(marcas.interna.nombre);
  });
  it("los textos del instalador nombran a la marca", () => {
    const wxl = leer("../../../src-tauri/instalador/es-ES.wxl");
    expect(wxl).toContain(`Abrir ${marcas.interna.nombre}`);
    expect(wxl).not.toMatch(/\bsfcal\b/);
  });
});
