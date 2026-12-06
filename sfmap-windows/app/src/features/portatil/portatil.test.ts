import { describe, expect, it, vi } from "vitest";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { cajaVisual, inflar, unionDe } from "../lienzo";
import { exportar, importar, validarEnvoltorio, type Documento, type Elemento } from "../modelo";
import { Portatil, type Puertas } from "./portatil";
import { avisoDescarga, cabePng, cajaPng, cajaPngQueCabe, incrustarImagenes, mensajeImportar, nombreDescarga, NO_GUARDADO } from "./reglas";

const PLANTILLA = join(__dirname, "../../../../plantillas/tu-negocio/Tu-negocio.sfmap");
const PNG_1PX = "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==";

const fig = (id: string, x: number, y: number, w = 100, h = 50): Elemento => ({ id, type: "shape", x, y, width: w, height: h, rotation: 0 });
const env = (els: Elemento[], extra: Record<string, unknown> = {}) =>
  JSON.stringify({ format: "sfmap", version: 1, kind: "canvas", name: "Prueba", document: { schemaVersion: 4, elements: els }, ...extra });

function puertas(over: Partial<Puertas> = {}) {
  const orden: string[] = [];
  const dichos: Array<[string, boolean]> = [];
  const escritos = new Map<string, Uint8Array>();
  const creados: Array<{ nombre: string; documento: Documento }> = [];
  const base: Puertas = {
    elegirAbrir: async () => { orden.push("elegirAbrir"); return "C:\\x\\a.sfmap"; },
    elegirGuardar: async (n, t) => { orden.push(`elegirGuardar:${n}:${t}`); return `C:\\x\\${n}.${t}`; },
    leer: async () => { orden.push("leer"); return env([fig("a", 0, 0)]); },
    escribir: async (r, d) => { orden.push("escribir"); escritos.set(r, d); },
    revelar: async () => { orden.push("revelar"); },
    decir: (t, e) => { dichos.push([t, e]); },
    alertar: (t) => { orden.push(`alertar:${t}`); },
    cerrarEditor: () => { orden.push("cerrarEditor"); },
    esperarGuardado: async () => { orden.push("esperarGuardado"); return true; },
    crearYAbrir: async (nombre, documento) => { orden.push("crearYAbrir"); creados.push({ nombre, documento }); return "id-nuevo"; },
    encuadrar: () => { orden.push("encuadrar"); },
    paginaActual: () => ({ nombre: "Mi lienzo", documento: { schemaVersion: 4, elements: [fig("a", 0, 0)], camera: { x: 1, y: 2, zoom: 0.5 } } as Documento }),
    elementos: () => [fig("a", 0, 0)],
    renderPng: async () => new Uint8Array([0x89, 0x50, 0x4e, 0x47]),
    incrustar: async () => PNG_1PX,
    ...over,
  };
  return { p: base, orden, dichos, escritos, creados };
}

describe("importar (main.swift:2062-2084)", () => {
  it("lee y valida, cierra el editor, espera el guardado, crea, abre, encuadra y avisa", async () => {
    const t = puertas();
    const r = await new Portatil(t.p).importar();
    expect(r).toEqual({ id: "id-nuevo", nombre: "Prueba", enlacesOmitidos: 0 });
    expect(t.orden).toEqual(["elegirAbrir", "leer", "cerrarEditor", "esperarGuardado", "crearYAbrir", "encuadrar"]);
    expect(t.dichos).toEqual([["Importado · Prueba", false]]);
  });

  it("cancelar el selector no hace nada", async () => {
    const t = puertas({ elegirAbrir: async () => null });
    expect(await new Portatil(t.p).importar()).toBeNull();
    expect(t.dichos).toEqual([]);
  });

  it("si el lienzo actual no se pudo guardar, NO importa (main.swift:2077)", async () => {
    const t = puertas({ esperarGuardado: async () => false });
    expect(await new Portatil(t.p).importar("C:\\a.sfmap")).toBeNull();
    expect(t.creados).toEqual([]);
    expect(t.dichos).toEqual([[NO_GUARDADO, true]]);
    expect(t.orden[t.orden.length - 1]).toBe(`alertar:${NO_GUARDADO}`);
  });

  it("un archivo invalido se rechaza ANTES de tocar el editor o el guardado, con barra roja y alerta", async () => {
    const t = puertas({ leer: async () => "{no es json" });
    expect(await new Portatil(t.p).importar("C:\\a.sfmap")).toBeNull();
    expect(t.orden).toEqual(["alertar:El archivo está dañado o no es un .sfmap: no se pudo leer su contenido."]);
    expect(t.dichos[0][1]).toBe(true);
  });

  it("un solo import a la vez: el segundo se ignora mientras vuela el primero", async () => {
    let soltar!: () => void;
    const t = puertas({ esperarGuardado: () => new Promise((ok) => { soltar = () => ok(true); }) });
    const po = new Portatil(t.p);
    const a = po.importar("C:\\a.sfmap");
    await vi.waitFor(() => expect(po.importando).toBe(true));
    expect(await po.importar("C:\\b.sfmap")).toBeNull();
    await vi.waitFor(() => expect(soltar).toBeTypeOf("function"));
    soltar();
    expect((await a)?.id).toBe("id-nuevo");
    expect(t.creados.length).toBe(1);
    expect(po.importando).toBe(false);
  });

  it("sanea al importar: links locales fuera, openOnClick false, regions fuera (ArchivoSFMap.swift:44-59)", async () => {
    const t = puertas({
      leer: async () => env([{ ...fig("a", 0, 0), link: "doc:x.md", openOnClick: true, origin: { pinned: true } }, { ...fig("b", 9, 9), link: "https://x.y" }], {}),
    });
    const r = await new Portatil(t.p).importar("C:\\a.sfmap");
    expect(r?.enlacesOmitidos).toBe(1);
    const els = t.creados[0].documento.elements as Elemento[];
    expect(els[0]).not.toHaveProperty("link");
    expect(els[0].openOnClick).toBe(false);
    expect(els[0]).not.toHaveProperty("origin");
    expect(els[1].link).toBe("https://x.y");
  });
});

describe("mensajes de error al importar, en espanol", () => {
  const fallo = (texto: string) => { try { importar(texto); } catch (e) { return mensajeImportar(texto, e); } return "OK"; };
  it("archivo danado, version desconocida, otro formato, embed", () => {
    expect(fallo("\u0000\u0001")).toBe("El archivo está dañado o no es un .sfmap: no se pudo leer su contenido.");
    expect(fallo(env([], { version: 2 }))).toBe("Este archivo es de una versión de Mapa Z que esta app no conoce (versión 2); solo abre la versión 1.");
    expect(fallo(JSON.stringify({ format: "otro", version: 1 }))).toBe("No es un archivo Mapa Z compatible (versión 1)");
    expect(fallo(env([{ id: "e", type: "embed" }]))).toContain("Los objetos HTML y widgets vivos no forman parte del formato portátil");
    expect(fallo(env([{ id: "i", type: "image", src: "/Users/x/a.png" }]))).toContain("Hay imágenes externas");
    expect(fallo(env([{ ...fig("a", 0, 0) }, { ...fig("a", 1, 1) }]))).toContain("Elementos sin identificador o duplicados");
  });
});

describe("descargar lienzo / plantilla (main.swift:2085-2105)", () => {
  it("nombre sugerido, titulo, escribe el envoltorio validado y revela", async () => {
    const t = puertas();
    const ruta = await new Portatil(t.p).descargar(true);
    expect(ruta).toBe("C:\\x\\Mi lienzo · plantilla.sfmap");
    expect(t.orden).toEqual(["cerrarEditor", "elegirGuardar:Mi lienzo · plantilla:sfmap", "escribir", "revelar"]);
    const texto = new TextDecoder().decode(t.escritos.get(ruta!)!);
    const j = JSON.parse(texto);
    expect(validarEnvoltorio(j)).toEqual({ ok: true });
    expect(j).toMatchObject({ format: "sfmap", version: 1, kind: "template", name: "Mi lienzo" });
    expect(j.document.camera).toEqual({ x: 1, y: 2, zoom: 0.5 });
    expect(Object.keys(j)).toEqual(["document", "format", "kind", "name", "version"]);
    expect(t.dichos).toEqual([["Archivo guardado", false]]);
  });

  it("con ruta dada no abre dialogo; revelar:false no abre el Explorador; avisa enlaces omitidos", async () => {
    const t = puertas({
      paginaActual: () => ({ nombre: "L", documento: { schemaVersion: 4, elements: [{ ...fig("a", 0, 0), link: "page:abc" }] } as Documento }),
    });
    expect(await new Portatil(t.p).descargar(false, { ruta: "C:\\o.sfmap", revelar: false })).toBe("C:\\o.sfmap");
    expect(t.orden).toEqual(["cerrarEditor", "escribir"]);
    expect(t.dichos).toEqual([["Archivo guardado · 1 enlaces locales omitidos", false]]);
  });

  it("sin pagina abierta no hace nada; un embed falla con alerta y no escribe", async () => {
    const sin = puertas({ paginaActual: () => null });
    expect(await new Portatil(sin.p).descargar(false)).toBeNull();
    expect(sin.orden).toEqual(["cerrarEditor"]);
    const mal = puertas({ paginaActual: () => ({ nombre: "L", documento: { schemaVersion: 4, elements: [{ id: "e", type: "embed" }] } as Documento }) });
    expect(await new Portatil(mal.p).descargar(false, { ruta: "C:\\o.sfmap" })).toBeNull();
    expect(mal.escritos.size).toBe(0);
    expect(mal.dichos[0][1]).toBe(true);
    expect(mal.orden.some((o) => o.startsWith("alertar:"))).toBe(true);
  });

  it("incrusta imagenes externas antes de exportar; sin src es error (ArchivoSFMap.swift:69-90)", async () => {
    const doc = { schemaVersion: 4, elements: [{ id: "i", type: "image", src: "https://x/y.png" }, { id: "j", type: "image", src: PNG_1PX }] } as Documento;
    const pedidas: string[] = [];
    const r = await incrustarImagenes(doc, async (s) => { pedidas.push(s); return PNG_1PX; });
    expect(pedidas).toEqual(["https://x/y.png"]);
    expect((r.elements as Elemento[]).map((e) => e.src)).toEqual([PNG_1PX, PNG_1PX]);
    expect((doc.elements as Elemento[])[0].src).toBe("https://x/y.png");
    await expect(incrustarImagenes({ schemaVersion: 4, elements: [{ id: "k", type: "image" }] } as Documento, async () => PNG_1PX)).rejects.toThrow("Imagen sin recurso");
  });
});

describe("exportar PNG (main.swift:1962-2018, SPEC A-4.11)", () => {
  it("caja visual + 48, escala 2, mismo redondeo que renderizarAImagen", () => {
    const els = [fig("a", 0, 0, 100, 50), fig("b", 300, 200, 10.5, 10)];
    const c = cajaPng(els)!;
    const u = inflar(unionDe(els.map((e) => cajaVisual(e)))!, 48);
    expect(c.rect).toEqual(u);
    expect(c.ancho).toBe(Math.ceil(u.width) * 2);
    expect(c.alto).toBe(Math.ceil(u.height) * 2);
    expect(cajaPng([])).toBeNull();
  });

  it("lienzo mas grande que el tope: se exporta a menor escala; vacio = 'nada que exportar'", async () => {
    expect(cabePng({ rect: { x: 0, y: 0, width: 1, height: 1 }, ancho: 8000, alto: 9999 })).toBe(true);
    expect(cabePng({ rect: { x: 0, y: 0, width: 1, height: 1 }, ancho: 8000, alto: 10000 })).toBe(false);
    const grande = puertas({ elementos: () => [fig("a", 0, 0, 10000, 10000)] });
    expect(await new Portatil(grande.p).exportarPng()).not.toBeNull();
    expect(grande.dichos[grande.dichos.length - 1]?.[0]).toMatch(/^exportado · \d+×\d+$/);
    const vacio = puertas({ elementos: () => [] });
    expect(await new Portatil(vacio.p).exportarPng()).toBeNull();
    expect(vacio.dichos).toEqual([["nada que exportar", false]]);
  });

  it("nombre <lienzo>.png, escribe y avisa W×H", async () => {
    const t = puertas();
    const ruta = await new Portatil(t.p).exportarPng();
    expect(ruta).toBe("C:\\x\\Mi lienzo.png");
    const c = cajaPng([fig("a", 0, 0)])!;
    expect(t.dichos).toEqual([[`exportado · ${c.ancho}×${c.alto}`, false]]);
  });
});

describe("ida y vuelta con la plantilla del kit", () => {
  it("importar -> exportar -> importar da el mismo documento y nombre", () => {
    const texto = readFileSync(PLANTILLA, "utf8");
    const a = importar(texto);
    const { texto: salida, enlacesOmitidos } = exportar(a.nombre, a.documento, a.plantilla);
    expect(enlacesOmitidos).toBe(0);
    const b = importar(salida);
    expect(b.nombre).toBe(a.nombre);
    expect(b.documento).toEqual(a.documento);
    expect((b.documento.elements as Elemento[]).length).toBe(200);
  });

  it("textos de la UI", () => {
    expect(nombreDescarga("Tu negocio", false)).toBe("Tu negocio");
    expect(nombreDescarga("Tu negocio", true)).toBe("Tu negocio · plantilla");
    expect(avisoDescarga(0)).toBe("Archivo guardado");
  });
});

describe("PNG que no cabe", () => {
  it("baja la escala hasta quedar bajo el tope, en vez de fallar", () => {
    const grande = [fig("g1", 0, 0), fig("g2", 6000, 4000)];
    const a2 = cajaPng(grande)!;
    const c = cajaPngQueCabe(grande)!;
    expect(c.ancho * c.alto).toBeLessThan(80_000_000);
    if (a2.ancho * a2.alto >= 80_000_000) expect(c.escala!).toBeLessThan(2);
    else expect(c.escala).toBe(2);
  });
});
