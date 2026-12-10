import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import catalogo from "./herramientas.json";

const contrato = readFileSync(new URL("../../../../../docs/contrato-mcp-api.md", import.meta.url), "utf8");
const seccion = (nombre: string) => {
  const ini = contrato.indexOf(`### \`${nombre}\``);
  expect(ini, `el contrato no tiene la sección de ${nombre}`).toBeGreaterThan(-1);
  const sig = contrato.indexOf("\n### ", ini + 5);
  return contrato.slice(ini, sig === -1 ? undefined : sig);
};

describe("las descripciones de tools/list dicen lo que dice el contrato", () => {
  const herramientas = catalogo.herramientas as { nombre: string; descripcion: string; parametros: { properties: Record<string, unknown> } }[];

  it("cada herramienta tiene su sección en el contrato y su descripción dice cuándo no usarla", () => {
    for (const h of herramientas) {
      expect(seccion(h.nombre).length).toBeGreaterThan(50);
      expect(h.descripcion).toMatch(/No la uses/);
    }
  });

  it("los parámetros del esquema son los que la tabla del contrato nombra", () => {
    for (const h of herramientas) {
      for (const p of Object.keys(h.parametros.properties)) {
        expect(seccion(h.nombre), `${h.nombre}.${p}`).toContain(`\`${p}`);
      }
    }
  });

  it("sfmap_seleccion pagina ids y elementos juntos, como el contrato", () => {
    const d = herramientas.find((h) => h.nombre === "sfmap_seleccion")!.descripcion;
    expect(seccion("sfmap_seleccion")).toContain("`ids` y `elementos` se paginan juntos");
    expect(d).toContain("ids y elementos se paginan juntos");
    expect(d).not.toContain("siempre la lista completa");
  });

  it("el tope de respuesta de 1 MiB está en el contrato, en tools/list de las tres listas y en el Rust", () => {
    const http = readFileSync(new URL("../../../src-tauri/src/puente/api/http.rs", import.meta.url), "utf8");
    expect(http).toContain("pub const RESPUESTA_MAX: usize = 1 << 20;");
    expect(http).toContain("pub const CUERPO_MAX: usize = 1 << 20;");
    expect(contrato).toContain("**Tope de respuesta: 1 MiB (1 048 576 bytes)**");
    expect(contrato).toMatch(/\| `RESPUESTA_DEMASIADO_GRANDE` \|/);
    for (const n of ["sfmap_mapas", "sfmap_leer", "sfmap_seleccion"]) {
      const d = herramientas.find((h) => h.nombre === n)!.descripcion;
      expect(d, n).toContain("1 MiB");
      expect(d, n).toContain("RESPUESTA_DEMASIADO_GRANDE con limite_sugerido");
    }
  });

  it("el corto corta a 120 caracteres en la API, como dicen el contrato y tools/list", () => {
    expect(seccion("sfmap_leer")).toContain("la API corta a 120");
    expect(herramientas.find((h) => h.nombre === "sfmap_leer")!.descripcion).toContain("hasta 120 caracteres cada uno (recortado: true");
  });

  it("sfmap_abrir no pide clave y sfmap_crear, sfmap_cambiar y sfmap_borrar sí, como el contrato", () => {
    expect(herramientas.filter((h) => (h as { lleva_clave?: boolean }).lleva_clave).map((h) => h.nombre)).toEqual(["sfmap_crear", "sfmap_cambiar", "sfmap_borrar"]);
    expect(seccion("sfmap_cambiar")).toContain("`ensayar`");
    expect(seccion("sfmap_borrar")).toContain("`ensayar`");
    expect(seccion("sfmap_abrir")).toContain("no exige `Idempotency-Key`");
  });

  it("sfmap_cambiar dice qué tipos no llevan texto, qué es sin_cambios y qué hacer para borrar", () => {
    const d = herramientas.find((h) => h.nombre === "sfmap_cambiar")!.descripcion;
    expect(d).toMatch(/tablas, imágenes, trazos ni incrustados/);
    expect(d).toContain("sin_cambios");
    expect(d).toMatch(/borrarlos \(para eso es sfmap_borrar\)/);
  });

  it("sfmap_borrar es la única destructiva y dice lo del candado, los conectores sin punta y el mapa cerrado", () => {
    const destructivas = herramientas.filter((h) => (h as unknown as { anotaciones: { destructiveHint: boolean } }).anotaciones.destructiveHint).map((h) => h.nombre);
    expect(destructivas).toEqual(["sfmap_borrar"]);
    const d = herramientas.find((h) => h.nombre === "sfmap_borrar")!.descripcion;
    expect(d).toContain("con_candado");
    expect(d).toContain("sin una de sus puntas");
    expect(d).toContain("no hay Ctrl+Z");
  });
});
