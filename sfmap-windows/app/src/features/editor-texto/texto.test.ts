import { describe, expect, it } from "vitest";
import type { Elemento, EstiloTexto } from "../modelo";
import { configEditor, decidirEnter, escribir, esTarjeta, remaquetar, textoEditable, type MedidorTexto } from "./texto";

const ancho = (t: string, e: EstiloTexto) => [...t].length * e.size * 0.5;
const alto = (e: EstiloTexto) => (e.lineHeight !== undefined ? e.size * e.lineHeight : e.size * 1.25);
const M: MedidorTexto = {
  medir: ancho,
  altoNatural: (e) => e.size * 1.25,
  cortar(texto, e, max) {
    const lineas: string[] = [];
    for (const p of texto.split("\n")) {
      let actual = "";
      for (const w of p.split(" ")) {
        const prueba = actual ? `${actual} ${w}` : w;
        if (ancho(prueba, e) <= max || !actual) actual = prueba; else { lineas.push(actual); actual = w; }
      }
      lineas.push(actual);
    }
    return { lineas, ancho: Math.max(...lineas.map((l) => ancho(l, e))), alto: lineas.length * alto(e) };
  },
  ajustar(texto, e, { maxAncho, maxAlto, minTamano = 8 }) {
    let tam = e.size;
    let r = M.cortar(texto, e, maxAncho);
    while (r.alto > maxAlto && tam - 1 >= minTamano) { tam -= 1; r = M.cortar(texto, { ...e, size: tam }, maxAncho); }
    return { lineas: r.lineas, alto: r.alto, tamano: tam };
  },
};

const base = (extra: Record<string, unknown>): Elemento =>
  ({ id: "a", x: 100, y: 50, width: 200, height: 120, rotation: 0, zIndex: 1, opacity: 1, locked: false, version: 1, createdAt: 1, updatedAt: 1, ...extra }) as Elemento;
const parte = (kind: string, text: string, size = 20, extra: Record<string, unknown> = {}) =>
  ({ kind, text, lines: [text], x: 16, y: 16, width: 168, height: size * 1.25, style: { family: "montserrat", weight: 700, size }, ...extra });

describe("textoEditable (Edicion.swift:130-144)", () => {
  it("texto, figura simple, tarjeta, seccion y codigo", () => {
    expect(textoEditable(base({ type: "text", text: "hola" }))).toBe("hola");
    expect(textoEditable(base({ type: "shape", text: [parte("title", "T"), parte("caption", "pie")] }))).toBe("T");
    expect(textoEditable(base({ type: "shape", text: [parte("title", "T"), parte("item", "a"), parte("chip", "c"), parte("item", "b")] }))).toBe("T\na\nb");
    expect(textoEditable(base({ type: "frame", title: "Sec" }))).toBe("Sec");
    expect(textoEditable(base({ type: "code", code: "x\ny" }))).toBe("x\ny");
    expect(textoEditable(base({ type: "shape", text: [] }))).toBe("");
  });
});

describe("escribir (Edicion.swift:157-210)", () => {
  it("bloque de texto: re-corta al ancho (min 40) y el alto = n x alto natural, redondeado arriba", () => {
    const e = escribir(base({ type: "text", width: 70, style: { family: "montserrat", weight: 500, size: 10 } }), "uno dos tres cuatro", M);
    expect(e.text).toBe("uno dos tres cuatro");
    expect(e.lines).toEqual(["uno dos tres", "cuatro"]);
    expect(e.height).toBe(Math.ceil(2 * 12.5));
  });
  it("figura sin partes: nace la parte con ESTILO_FIGURA (700/20) centrada; vacio no toca nada", () => {
    const e0 = base({ type: "shape", text: [] });
    expect(escribir(e0, "", M)).toBe(e0);
    const e = escribir(e0, "Hola", M);
    const p = (e.text as Record<string, unknown>[])[0];
    expect(p.kind).toBe("title");
    expect(p.style).toEqual({ family: "montserrat", weight: 700, size: 20 });
    expect(p.lines).toEqual(["Hola"]);
    expect(p.y).toBe(Math.max(16, (120 - 25) / 2));
  });
  it("nota: el texto se ENCOGE hasta caber (C-1.3), nunca por debajo de 11, y la nota no crece", () => {
    const e = escribir(base({ type: "shape", role: "nota", width: 220, height: 160, text: [] }), "palabra ".repeat(30).trim(), M);
    const p = (e.text as Record<string, unknown>[])[0] as { style: EstiloTexto; height: number };
    expect(p.style.size).toBeLessThan(20);
    expect(p.style.size).toBeGreaterThanOrEqual(11);
    expect(e.width).toBe(220);
    expect(e.height).toBe(160);
  });
  it("figura simple: cambia SOLO la primera parte; el estilo de la mano se conserva (familia y peso)", () => {
    const e = escribir(base({ type: "shape", text: [parte("title", "viejo", 18, { style: { family: "caveat", weight: 400, size: 18 } })] }), "nuevo", M);
    const p = (e.text as Record<string, unknown>[])[0] as { text: string; style: EstiloTexto };
    expect(p.text).toBe("nuevo");
    expect(p.style.family).toBe("caveat");
    expect(p.style.weight).toBe(400);
  });
  it("tarjeta: linea 1 = titulo, lineas no vacias (recortadas) = items; chip y pie se conservan", () => {
    const e0 = base({ type: "shape", text: [parte("title", "T"), parte("item", "a", 14), parte("chip", "CH", 11), parte("caption", "pie", 12)] });
    expect(esTarjeta(e0)).toBe(true);
    const e = escribir(e0, "Nuevo\n  uno \n\ndos", M);
    const ps = e.text as { kind: string; text: string }[];
    expect(ps.map((p) => `${p.kind}:${p.text}`)).toEqual(["title:Nuevo", "item:uno", "item:dos", "chip:CH", "caption:pie"]);
  });
  it("codigo: alto = 36 + n x tamano x 1,5; seccion: titulo", () => {
    const c = escribir(base({ type: "code", style: { family: "jetbrains-mono", weight: 500, size: 14 } }), "a\nb\nc", M);
    expect(c.height).toBe(36 + 3 * 14 * 1.5);
    expect(c.code).toBe("a\nb\nc");
    expect(escribir(base({ type: "frame", title: "x" }), "Ventas", M).title).toBe("Ventas");
  });
});

describe("remaquetar (Edicion.swift:223-279, A-10.4)", () => {
  it("tarjeta: title/item envuelven al ancho interno apilados (+8 tras titulo, +4 tras item), chip abajo-derecha, pie >= 220", () => {
    const e = remaquetar(base({ type: "shape", width: 160, height: 200, text: [parte("title", "Titulo largo de verdad", 20), parte("item", "a", 10), parte("chip", "CH", 10), parte("caption", "pie", 10)] }), M);
    const ps = e.text as Record<string, number & string>[] as unknown as { kind: string; x: number; y: number; width: number; height: number; lines: string[] }[];
    const [t, i, ch, pie] = ps;
    expect(t.width).toBe(128);
    expect(t.lines.length).toBeGreaterThan(1);
    expect(i.y).toBe(16 + t.height + 8);
    expect(ch.width).toBe(Math.ceil(2 * 5) + 16);
    expect(ch.x).toBe(Math.max(16, 160 - 16 - ch.width));
    expect(ch.y).toBe(200 - 16 - (Math.ceil(12.5) + 4));
    expect(pie.width).toBe(220);
    expect(pie.y).toBe(210);
  });
  it("una parte sin kind en una tarjeta se pierde (Swift `?? \"\"` en remaquetar)", () => {
    const sinKind = { ...parte("title", "x"), kind: undefined };
    const e = remaquetar(base({ type: "shape", text: [parte("title", "T"), parte("item", "a"), sinKind] }), M);
    expect((e.text as unknown[]).length).toBe(2);
  });
  it("texto libre: lineas y alto al ancho nuevo", () => {
    const e = remaquetar(base({ type: "text", width: 30, text: "aa bb cc dd", style: { family: "montserrat", weight: 500, size: 10 } }), M);
    expect(e.lines).toEqual(["aa bb cc", "dd"]);
  });
});

describe("configEditor (EditorTexto.swift:46-153)", () => {
  it("inset 16 en figura, 14 en codigo, 0 en texto; alto minimo 28", () => {
    expect(configEditor(base({ type: "shape", text: [] })).caja).toEqual({ x: 116, y: 66, width: 168, height: 88 });
    expect(configEditor(base({ type: "code", code: "" })).caja).toEqual({ x: 114, y: 64, width: 172, height: 92 });
    expect(configEditor(base({ type: "text", height: 20, text: "" })).caja).toEqual({ x: 100, y: 50, width: 200, height: 28 });
  });
  it("fuente de partida: texto = su estilo; codigo = mono; figura = primera parte; sin partes = 800/14", () => {
    expect(configEditor(base({ type: "text", style: { family: "caveat", weight: 400, size: 30 } })).estilo).toEqual({ family: "caveat", weight: 400, size: 30 });
    expect(configEditor(base({ type: "code", style: { family: "montserrat", weight: 500, size: 14 } })).estilo.family).toBe("jetbrains-mono");
    expect(configEditor(base({ type: "shape", text: [parte("title", "T", 22)] })).estilo.size).toBe(22);
    expect(configEditor(base({ type: "shape", text: [] })).estilo).toEqual({ family: "montserrat", weight: 800, size: 14 });
  });
  it("centra en vertical solo la figura; multilinea en codigo y tarjeta; alineacion del modelo", () => {
    const f = configEditor(base({ type: "shape", text: [] }));
    expect([f.centraVertical, f.multilinea, f.alineacion]).toEqual([true, false, "center"]);
    const c = configEditor(base({ type: "code" }));
    expect([c.centraVertical, c.multilinea, c.alineacion]).toEqual([false, true, "left"]);
    const t = configEditor(base({ type: "shape", text: [parte("title", "T"), parte("item", "i", 14)] }));
    expect(t.multilinea).toBe(true);
    expect(t.tarjeta?.item.size).toBe(14);
    expect(configEditor(base({ type: "text", align: "center" })).alineacion).toBe("center");
    expect(configEditor(base({ type: "shape", text: [], origin: {} })).alineacion).toBe("left");
  });
});

describe("Enter (EditorTexto.swift:223-240)", () => {
  it("una linea: Enter guarda, Shift+Enter salta; multilinea: Enter salta, Ctrl+Enter guarda", () => {
    expect(decidirEnter(false, { ctrl: false, shift: false })).toBe("guardar");
    expect(decidirEnter(false, { ctrl: false, shift: true })).toBe("salto");
    expect(decidirEnter(false, { ctrl: true, shift: false })).toBe("guardar");
    expect(decidirEnter(true, { ctrl: false, shift: false })).toBe("salto");
    expect(decidirEnter(true, { ctrl: true, shift: false })).toBe("guardar");
    expect(decidirEnter(true, { ctrl: true, shift: true })).toBe("salto");
  });
});
