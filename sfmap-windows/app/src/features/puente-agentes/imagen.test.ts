import { describe, expect, it } from "vitest";
import { editable, escribir, remaquetar, textoEditable, type MedidorTexto } from "../editor-texto/texto";
import { paletas } from "../barra-contextual";
import { crear, type Documento, type Elemento, type Medidor } from "../modelo";
import { ApiPuente, type Ctx, type PaginaLeida, type Ventana } from "./api";
import { fabricar, idsDerivados } from "./fabricar";
import { analizarImagen, esFallo, peligroDeSvg, svgParaDibujar, tamanoDeBytes, tamanoDeSvg } from "./imagen";
import { validar } from "./validar";

const medidor: Medidor = {
  cortar: (t) => ({ lineas: [t], ancho: t.length * 10, alto: 24 }),
  ajustar: (t, e) => ({ lineas: [t], alto: 24, tamano: e.size }),
  medir: (t) => t.length * 8,
};
const med: MedidorTexto = { ...medidor, altoNatural: () => 20 };
const ejecutar: Ctx = { cliente: "mcp", fase: "ejecutar", clave: "K", semilla: "ffffffffff" + "0".repeat(54) };
const validarCtx: Ctx = { cliente: "mcp", fase: "validar" };

const bytes = (...b: number[]) => btoa(String.fromCharCode(...b));
const PNG_3X2 = bytes(0x89, 0x50, 0x4e, 0x47, 13, 10, 26, 10, 0, 0, 0, 13, 0x49, 0x48, 0x44, 0x52, 0, 0, 0, 3, 0, 0, 0, 2, 8, 6, 0, 0, 0, 0, 0, 0);
const GIF_5X4 = bytes(0x47, 0x49, 0x46, 0x38, 0x39, 0x61, 5, 0, 4, 0, 0, 0);
const ICONO = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 32"><rect width="64" height="32" fill="#8C27F1"/></svg>';

function ventana() {
  const pagina: PaginaLeida = { id: "p", nombre: "P", version: 1, documento: { schemaVersion: 4, elements: [] } as Documento };
  const dibujados: string[] = [];
  const v = {
    arrancado: () => true, esperarArranque: async () => true, modo: () => "local",
    rutas: async () => ({ aislada: true, soloLectura: false }), abierta: () => null, elementos: () => [],
    seleccion: () => new Set<string>(), ocupacion: () => null,
    listar: async () => ({ paginas: [{ id: "p", nombre: "P", carpeta: null }], carpetas: [] }),
    leerPagina: async () => structuredClone(pagina),
    guardarPagina: async (_id: string, _v: number, doc: Documento) => { pagina.documento = doc; return ++pagina.version; },
    falloDe: () => ({ tipo: "otro", aviso: "" }),
    escritor: { escribir: (e: Elemento, t: string) => escribir(e, t, med), remaquetar: (e: Elemento) => remaquetar(e, med), textoDe: textoEditable, admiteTexto: editable, medidorEstilo: med },
    zSiguiente: () => 1, medidor, dormir: async () => undefined,
    rasterizarSvg: async (svg: string) => { dibujados.push(svg); return `data:image/png;base64,${PNG_3X2}`; },
  } as unknown as Ventana;
  return { v, pagina, dibujados };
}

describe("fuentes de una imagen", () => {
  it("exactamente una de ruta, svg o datos", () => {
    const ninguna = analizarImagen({}, "elementos[0]");
    expect(esFallo(ninguna) && ninguna.campo).toBe("elementos[0]");
    const dos = analizarImagen({ svg: ICONO, datos: PNG_3X2, mime: "image/png" }, "elementos[0]");
    expect(esFallo(dos) && dos.campo).toBe("elementos[0].datos");
    expect(esFallo(dos) && dos.esperado).toContain("exactamente una fuente");
  });

  it("un SVG da su tamaño por width y height, por viewBox o por uno y la proporción", () => {
    expect(tamanoDeSvg('<svg width="40" height="20px">')).toEqual({ width: 40, height: 20 });
    expect(tamanoDeSvg('<svg viewBox="0 0 64 32">')).toEqual({ width: 64, height: 32 });
    expect(tamanoDeSvg('<svg width="128" viewBox="0,0,64,32">')).toEqual({ width: 128, height: 64 });
    expect(tamanoDeSvg('<svg width="50%">')).toBeNull();
    const sin = analizarImagen({ svg: "<svg><circle r='3'/></svg>" }, "elementos[1]");
    expect(esFallo(sin) && sin.esperado).toContain("viewBox");
  });

  it("un SVG con script, eventos, foreignObject o referencias externas se rechaza diciendo qué trae", () => {
    expect(peligroDeSvg('<svg><script>alert(1)</script></svg>')).toContain("script");
    expect(peligroDeSvg('<svg onload="x()"></svg>')).toContain("on…=");
    expect(peligroDeSvg("<svg><foreignObject/></svg>")).toContain("foreignObject");
    expect(peligroDeSvg('<svg><image href="https://x.com/a.png"/></svg>')).toContain("https://x.com");
    expect(peligroDeSvg('<svg><rect style="fill:url(http://x/y)"/></svg>')).toContain("url(");
    expect(peligroDeSvg('<svg><use xlink:href="#a"/><rect fill="url(#g)"/></svg>')).toBeNull();
    const r = analizarImagen({ svg: '<svg viewBox="0 0 1 1"><script/></svg>' }, "elementos[0]");
    expect(esFallo(r) && r.esperado).toContain("quítalo");
  });

  it("para dibujarlo le pone el tamaño natural y el xmlns en la raíz", () => {
    expect(svgParaDibujar('<svg viewBox="0 0 4 2" width="50%"><g/></svg>', { width: 4, height: 2 }))
      .toBe('<svg width="4" height="2" xmlns="http://www.w3.org/2000/svg" viewBox="0 0 4 2"><g/></svg>');
  });

  it("datos: base64 con mime que coincide, tamaño de la cabecera y tope", () => {
    const ok = analizarImagen({ datos: PNG_3X2, mime: "image/png" }, "e");
    expect(!esFallo(ok) && ok.natural).toEqual({ width: 3, height: 2 });
    const gif = analizarImagen({ datos: GIF_5X4, mime: "image/gif" }, "e");
    expect(!esFallo(gif) && gif.natural).toEqual({ width: 5, height: 4 });
    const otro = analizarImagen({ datos: PNG_3X2, mime: "image/jpeg" }, "e");
    expect(esFallo(otro) && otro.campo).toBe("e.mime");
    const sinMime = analizarImagen({ datos: PNG_3X2 }, "e");
    expect(esFallo(sinMime) && sinMime.campo).toBe("e.mime");
    const malo = analizarImagen({ datos: "no es base64!", mime: "image/png" }, "e");
    expect(esFallo(malo) && malo.esperado).toContain("base64");
    const grande = analizarImagen({ datos: PNG_3X2, mime: "image/png" }, "e", 10);
    expect(esFallo(grande) && grande.esperado).toContain("hasta");
    const prefijo = analizarImagen({ datos: `data:image/png;base64,${PNG_3X2}`, mime: "image/png" }, "e");
    expect(esFallo(prefijo) && prefijo.esperado).toContain("sin el prefijo");
  });

  it("lee el tamaño de jpg y webp", () => {
    const jpg = Uint8Array.from([0xff, 0xd8, 0xff, 0xe0, 0, 4, 0, 0, 0xff, 0xc0, 0, 11, 8, 0, 7, 0, 9, 3, 0, 0, 0]);
    expect(tamanoDeBytes(jpg, "image/jpeg")).toEqual({ width: 9, height: 7 });
    const webp = new Uint8Array(30);
    webp.set([..."RIFF"].map((c) => c.charCodeAt(0)), 0);
    webp.set([..."WEBPVP8X"].map((c) => c.charCodeAt(0)), 8);
    webp.set([99, 0, 0, 49, 0, 0], 24);
    expect(tamanoDeBytes(webp, "image/webp")).toEqual({ width: 100, height: 50 });
  });
});

describe("imagen y tinta en sfmap_crear", () => {
  it("el esquema admite imagen y tinta; una tinta de un punto o de puntos sin y no", () => {
    expect(validar("sfmap_crear", { pagina: "p", elementos: [{ tipo: "imagen", centro: { x: 0, y: 0 }, svg: ICONO, ancho: 120 }] })).toBeNull();
    expect(validar("sfmap_crear", { pagina: "p", elementos: [{ tipo: "tinta", puntos: [[0, 0], [10, 5]], grosor: 6, color: "rojo", marcador: true }] })).toBeNull();
    expect(validar("sfmap_crear", { pagina: "p", elementos: [{ tipo: "tinta", puntos: [[0, 0]] }] })?.detalles).toMatchObject({ campo: "elementos[0].puntos" });
    expect(validar("sfmap_crear", { pagina: "p", elementos: [{ tipo: "tinta", puntos: [[0, 0], [1]] }] })?.codigo).toBe("PARAMETRO_INVALIDO");
    expect(validar("sfmap_crear", { pagina: "p", elementos: [{ tipo: "imagen", centro: { x: 0, y: 0 }, url: "https://x" }] })?.codigo).toBe("PARAMETRO_DESCONOCIDO");
  });

  it("los ids llevan el prefijo de la fábrica: img e ink", () => {
    expect(idsDerivados("ffffffffff", [{ tipo: "imagen", centro: { x: 0, y: 0 }, svg: ICONO }, { tipo: "tinta", puntos: [[0, 0], [1, 1]] }]))
      .toEqual(["img-e13wu1of-0", "ink-e13wu1of-1"]);
  });

  it("la tinta sale de crear.tinta con presión 0,5, el grosor del lápiz y el color de la paleta", () => {
    const [t] = fabricar([{ tipo: "tinta", puntos: [[10, 20], [30, 25], [20, 60]], color: "azul" }], ["ink-a"], 3, medidor, (x) => x, 1000);
    const mano = crear.tinta([{ x: 10, y: 20, p: 0.5 }, { x: 30, y: 25, p: 0.5 }, { x: 20, y: 60, p: 0.5 }], 3, 4, false, paletas.TRAZOS.find((m) => m.id === "azul")!.color!, { ahora: 1000 })!;
    expect({ ...t, id: 0 }).toEqual({ ...mano, id: 0 });
    expect(t).toMatchObject({ x: 10, y: 20, width: 20, height: 40, size: 4, highlighter: false });
  });

  it("una imagen de datos mide como la pegada; con ancho conserva la proporción", () => {
    const [a, b] = fabricar([
      { tipo: "imagen", centro: { x: 0, y: 0 }, datos: PNG_3X2, mime: "image/png" },
      { tipo: "imagen", centro: { x: 100, y: 100 }, datos: PNG_3X2, mime: "image/png", ancho: 300 },
    ], ["img-a", "img-b"], 1, medidor, (x) => x, 1000);
    expect(a).toMatchObject({ type: "image", width: 3, height: 2, naturalWidth: 3, naturalHeight: 2, src: `data:image/png;base64,${PNG_3X2}` });
    expect(b).toMatchObject({ x: -50, y: 0, width: 300, height: 200 });
  });

  it("un SVG inline se dibuja a PNG y queda incrustado con su tamaño natural; con opacidad de estilo", async () => {
    const f = ventana();
    const r = await new ApiPuente(f.v).atender("sfmap_crear", { pagina: "p", elementos: [
      { tipo: "imagen", centro: { x: 0, y: 0 }, svg: ICONO, estilo: { opacidad: 0.5 } },
      { tipo: "tinta", puntos: [[0, 0], [5, 5]], marcador: true, estilo: { borde: "verde", grosor: 13 } }] }, ejecutar) as { ok: { elementos: { id: string; tipo: string; width: number }[] } };
    expect(r.ok.elementos.map((e) => [e.tipo, e.width])).toEqual([["image", 64], ["ink", 5]]);
    expect(f.dibujados[0]).toContain('width="64" height="32"');
    const [img, ink] = f.pagina.documento.elements as Elemento[];
    expect(img).toMatchObject({ src: `data:image/png;base64,${PNG_3X2}`, naturalWidth: 64, naturalHeight: 32, opacity: 0.5 });
    expect(ink).toMatchObject({ size: 13, highlighter: true, color: paletas.TRAZOS.find((m) => m.id === "verde")!.color });
  });

  it("los errores de imagen y de color de tinta llegan en la fase de validar con su campo", async () => {
    const api = new ApiPuente(ventana().v);
    const r1 = await api.atender("sfmap_crear", { pagina: "p", elementos: [{ tipo: "nota", centro: { x: 0, y: 0 } }, { tipo: "imagen", centro: { x: 0, y: 0 } }] }, validarCtx) as { error: { codigo: string; detalles: { campo: string }; que_hacer: string } };
    expect(r1.error).toMatchObject({ codigo: "PARAMETRO_INVALIDO", detalles: { campo: "elementos[1]" } });
    expect(r1.error.que_hacer).toContain("`clave` = `detalles.clave`");
    const r2 = await api.atender("sfmap_crear", { pagina: "p", elementos: [{ tipo: "imagen", centro: { x: 0, y: 0 }, svg: '<svg viewBox="0 0 1 1" onclick="x"/>' }] }, validarCtx) as { error: { detalles: { campo: string } } };
    expect(r2.error.detalles.campo).toBe("elementos[0].svg");
    const r3 = await api.atender("sfmap_crear", { pagina: "p", elementos: [{ tipo: "tinta", puntos: [[0, 0], [1, 1]], color: "fucsia" }] }, validarCtx) as { error: { detalles: { campo: string } } };
    expect(r3.error.detalles.campo).toBe("elementos[0].color");
  });

  it("un SVG que el navegador no dibuja es PARAMETRO_INVALIDO y no escribe", async () => {
    const f = ventana();
    f.v.rasterizarSvg = async () => { throw new Error("decode"); };
    const r = await new ApiPuente(f.v).atender("sfmap_crear", { pagina: "p", elementos: [{ tipo: "imagen", centro: { x: 0, y: 0 }, svg: '<svg viewBox="0 0 2 2"><g></svg>' }] }, ejecutar) as { error: { detalles: { campo: string } } };
    expect(r.error.detalles.campo).toBe("elementos[0].svg");
    expect(f.pagina.version).toBe(1);
  });
});
