/// <reference types="node" />
import { describe, expect, it } from "vitest";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import {
  crear, el, elementos, exportar, importar, parse, reemplazarElemento, serialize, validarEnvoltorio,
  type Documento, type Elemento, type Envoltorio, type Json, type JsonObjeto, type Medidor,
} from "./index";

const PLANTILLAS = process.env.SFMAP_PLANTILLAS ?? resolve(__dirname, "../../../../plantillas");
const SALIDA = process.env.SFMAP_SALIDA ?? join(tmpdir(), "sfmap-modelo");
const ARCHIVOS = {
  "tu-negocio": join(PLANTILLAS, "tu-negocio/Tu-negocio.sfmap"),
  "mapa-de-claridad": join(PLANTILLAS, "mapa-de-claridad/Mapa-de-Claridad.sfmap"),
};
const AHORA = 1_800_000_000_123;

function leer(nombre: keyof typeof ARCHIVOS): string {
  const f = ARCHIVOS[nombre];
  if (!existsSync(f)) throw new Error(`No encuentro ${f}. Si defines SFMAP_PLANTILLAS, apunta a una carpeta con tu-negocio/ y mapa-de-claridad/.`);
  return readFileSync(f, "utf8");
}

const clon = <T>(v: T): T => JSON.parse(JSON.stringify(v)) as T;

const medidorFalso: Medidor = {
  cortar: (t) => ({ lineas: [t], ancho: t.length * 10, alto: 26 }),
  ajustar: (t, e) => ({ lineas: [t], alto: 26, tamano: e.size }),
  medir: (t) => t.length * 8,
};

describe.each(Object.keys(ARCHIVOS) as (keyof typeof ARCHIVOS)[])("plantilla %s", (nombre) => {
  const original = leer(nombre);
  const crudoOriginal = JSON.parse(original) as Envoltorio;

  it("a. ida y vuelta parse -> serialize sin diferencias", () => {
    const salida = serialize(parse(original));
    expect(JSON.parse(salida)).toStrictEqual(crudoOriginal);
    expect(serialize(parse(salida))).toBe(salida);
  });

  it("b. mutar un elemento de cada tipo conserva lo que no se toco", () => {
    const env = parse(original);
    const regions: Json = [{ id: "r-prueba", version: 3, spec: { kind: "flujo", nodos: [1, 2] } }];
    let doc: Documento = { ...env.document, regions, futureField: { anidado: [true, null, "x"] } };

    const tipos = [...new Set(elementos(doc).map((e) => el.tipo(e)))];
    const antes = new Map<string, Elemento>();
    for (const t of tipos) {
      const e0 = elementos(doc).find((e) => el.tipo(e) === t)!;
      const e1: Elemento = { ...e0, campoFuturo: { lista: [1, 2.5, "tres"] } };
      antes.set(el.id(e1), clon(e1));
      let e = el.mover(e1, 10, -5, { ahora: AHORA });
      switch (t) {
        case "text": e = el.ponerTextoLibre(e, "Texto editado", ["Texto editado"], { ahora: AHORA }); break;
        case "frame": e = el.ponerTitulo(e, "Sección editada", { ahora: AHORA }); break;
        case "connector": e = el.ponerEtiqueta(e, "etiqueta editada", { ahora: AHORA }); break;
        case "shape": e = el.ponerPartesTexto(e, [{
          kind: "title", text: "Figura editada", lines: ["Figura editada"], x: 16, y: 16, width: 100, height: 26,
          style: { family: "montserrat", weight: 700, size: 20 },
        }], { ahora: AHORA }); break;
      }
      e = t === "ink"
        ? el.ponerColorTinta(e, "#123456", { ahora: AHORA })
        : el.ponerColor(e, { stroke: "#445566", fill: "#ABCDEF" }, { ahora: AHORA });
      doc = reemplazarElemento(doc, e);
    }

    const mutado: Envoltorio = { ...env, document: doc };
    const texto = serialize(mutado);
    mkdirSync(SALIDA, { recursive: true });
    writeFileSync(join(SALIDA, `${nombre}-mutado.sfmap`), texto, "utf8");

    expect(texto).not.toMatch(/"(version|schemaVersion)":-?\d+\.\d/);
    expect(texto).toMatch(/^\{"document":\{.*"schemaVersion":4\}/s);
    expect(texto.match(/"version":\d+[,}]/g)?.length).toBe(elementos(doc).length + 1 + 1);

    const leido = JSON.parse(texto) as Envoltorio;
    expect(validarEnvoltorio(leido)).toEqual({ ok: true });
    expect(leido.document.regions).toStrictEqual(regions);
    expect(leido.document.futureField).toStrictEqual({ anidado: [true, null, "x"] });
    expect(leido.document.camera).toStrictEqual(crudoOriginal.document.camera);

    const porId = new Map(elementos(leido.document).map((e) => [el.id(e), e]));
    const tocadas = new Set(["x", "y", "updatedAt", "color", "text", "lines", "title", "label"]);
    for (const [id, a] of antes) {
      const d = porId.get(id)!;
      for (const k of Object.keys(a)) if (!tocadas.has(k)) expect(d[k], `${id}.${k}`).toStrictEqual(a[k]);
      expect(d.campoFuturo).toStrictEqual({ lista: [1, 2.5, "tres"] });
      expect(d.x).toBe(el.x(a) + 10);
      expect(d.y).toBe(el.y(a) - 5);
      expect(d.version).toBe(a.version);
      expect(Number.isInteger(d.version)).toBe(true);
      expect(d.updatedAt).toBe(AHORA);
      expect(d.createdAt).toBe(a.createdAt);
      if (el.tipo(d) === "ink") {
        expect(d.color).toBe("#123456");
      } else {
        const c = d.color as JsonObjeto;
        expect(c.explicit).toBe(true);
        expect(c.stroke).toBe("#445566");
        expect(c.fill).toBe("#ABCDEF");
        for (const [k, v] of Object.entries((a.color as JsonObjeto | undefined) ?? {})) {
          if (!["stroke", "fill", "explicit"].includes(k)) expect(c[k]).toStrictEqual(v);
        }
      }
    }
    for (const e of elementos(crudoOriginal.document)) {
      if (!antes.has(el.id(e))) expect(porId.get(el.id(e))).toStrictEqual(e);
    }
    expect(porId.size).toBe(crudoOriginal.document.elements.length);
  });

  it("importar (paridad Mac) sanea regions/origin y la plantilla da 0 enlaces omitidos", () => {
    const env = parse(original);
    const conRegions = serialize({ ...env, document: { ...env.document, regions: [{ id: "r" }] } });
    const imp = importar(conRegions);
    expect(imp.enlacesOmitidos).toBe(0);
    expect(imp.plantilla).toBe(true);
    expect(imp.documento.regions).toBeUndefined();
    expect(imp.documento.elements.length).toBe(env.document.elements.length);
    const exp = exportar(imp.nombre, imp.documento, true);
    expect(JSON.parse(exp.texto)).toStrictEqual(crudoOriginal);
  });
});

describe("d. el validador rechaza archivos rotos", () => {
  const base = parse(leer("tu-negocio"));
  const conDoc = (f: (d: Documento) => void, envF?: (e: JsonObjeto) => void) => {
    const e = clon(base) as Envoltorio;
    f(e.document);
    envF?.(e);
    return e as Json;
  };
  const primero = (d: Documento, tipo: string) => elementos(d).find((e) => e.type === tipo)!;
  const motivo = (j: Json, op?: Parameters<typeof validarEnvoltorio>[2], bytes?: number) => {
    const r = validarEnvoltorio(j, bytes, op);
    return r.ok ? "OK" : r.motivo;
  };

  it("acepta las dos plantillas", () => {
    for (const n of ["tu-negocio", "mapa-de-claridad"] as const) {
      expect(validarEnvoltorio(JSON.parse(leer(n)))).toEqual({ ok: true });
    }
  });

  const casos: [string, Json, RegExp, Parameters<typeof validarEnvoltorio>[2]?, number?][] = [
    ["id duplicado", conDoc((d) => { (d.elements[1] as JsonObjeto).id = (d.elements[0] as JsonObjeto).id; }), /duplicados/],
    ["id vacio", conDoc((d) => { (d.elements[0] as JsonObjeto).id = ""; }), /identificador/],
    ["embed", conDoc((d) => { d.elements.push(crear.embed({ x: 0, y: 0 }, "https://x.test", 1, { ahora: AHORA })); }), /HTML y widgets/],
    ["role widget", conDoc((d) => { (d.elements[0] as JsonObjeto).role = "widget"; }), /HTML y widgets/],
    ["clave html", conDoc((d) => { (d.elements[0] as JsonObjeto).html = "<b>x</b>"; }), /HTML y widgets/],
    ["imagen > limite simulado", conDoc(() => {}), /Imagen dañada o demasiado grande/, { limiteImagenBytes: 1000 }],
    ["imagen externa", conDoc((d) => { primero(d, "image").src = "/Users/ana/foto.png"; }), /imágenes externas/],
    ["imagen no decodificable", conDoc((d) => { primero(d, "image").src = "data:image/png;base64,AAAAAAAAAAAA"; }), /dañada/],
    ["version de envoltorio 2", conDoc(() => {}, (e) => { e.version = 2; }), /versión 1/],
    ["version de envoltorio no numerica", conDoc(() => {}, (e) => { e.version = "uno"; }), /versión 1/],
    ["format distinto", conDoc(() => {}, (e) => { e.format = "excalidraw"; }), /versión 1/],
    ["geometria no numerica", conDoc((d) => { (d.elements[0] as JsonObjeto).x = "abc"; }), /Geometría/],
    ["zoom fuera de rango", conDoc((d) => { d.camera = { x: 0, y: 0, zoom: 100 }; }), /Zoom/],
    ["camara sin x", conDoc((d) => { d.camera = { y: 0, zoom: 1 }; }), /Cámara/],
    ["demasiados elementos", conDoc(() => {}), /versión 1/, { limiteElementos: 10 }],
    ["archivo demasiado grande", conDoc(() => {}), /128 MB/, { limiteBytes: 1000 }, 5000],
  ];
  it.each(casos)("rechaza: %s", (_n, j, re, op, bytes) => {
    expect(motivo(j, op, bytes)).toMatch(re);
  });

  it("escribe controles de rechazo para la referencia", () => {
    mkdirSync(SALIDA, { recursive: true });
    writeFileSync(join(SALIDA, "rechazo-id-duplicado.sfmap"), JSON.stringify(casos[0][1]));
    writeFileSync(join(SALIDA, "rechazo-imagen-externa.sfmap"), JSON.stringify(casos[6][1]));
    expect(casos[0][0]).toBe("id duplicado");
    expect(casos[6][0]).toBe("imagen externa");
  });

  it("serialize se niega a escribir un NaN", () => {
    expect(() => serialize(conDoc((d) => { (d.elements[0] as JsonObjeto).x = NaN; }) as JsonObjeto)).toThrow(/no finito/);
    expect(() => el.mover(primero(base.document, "text"), NaN, 0)).toThrow(/finitos/);
  });
});

describe("tolerante al LEER, estricto al ESCRIBIR", () => {
  const base = parse(leer("tu-negocio"));
  const tolerante = (() => {
    const e = clon(base) as JsonObjeto;
    e.version = "1";
    const d = e.document as Documento;
    d.schemaVersion = 3;
    const els = d.elements as JsonObjeto[];
    els[0].version = "1";
    els[1].version = 1.5;
    els[2].x = "12.5";
    els[3].width = "100";
    return e;
  })();
  const sinSchema = (() => { const e = clon(base) as JsonObjeto; delete (e.document as JsonObjeto).schemaVersion; return e; })();

  it("acepta version en texto, numeros como cadena y schemaVersion 3 o ausente", () => {
    expect(validarEnvoltorio(tolerante)).toEqual({ ok: true });
    expect(validarEnvoltorio(sinSchema)).toEqual({ ok: true });
    expect(() => importar(JSON.stringify(tolerante))).not.toThrow();
    mkdirSync(SALIDA, { recursive: true });
    writeFileSync(join(SALIDA, "tolerancia.sfmap"), JSON.stringify(tolerante));
  });

  it("al escribir normaliza enteros, version del envoltorio y schemaVersion", () => {
    const txt = serialize(parse(JSON.stringify(tolerante)));
    const j = JSON.parse(txt) as Envoltorio;
    expect(j.version).toBe(1);
    expect(j.document.schemaVersion).toBe(4);
    const els = j.document.elements as JsonObjeto[];
    expect(els[0].version).toBe(1);
    expect(els[1].version).toBe(2);
    expect(els[2].x).toBe("12.5");
    expect(txt).not.toMatch(/"(version|schemaVersion)":("|-?\d+\.\d)/);
    expect(JSON.parse(serialize(sinSchema)).document.schemaVersion).toBe(4);
    expect(tolerante.version).toBe("1");
  });
});

describe("crear: defaults de Crear.swift", () => {
  const op = { ahora: AHORA };
  it("campos comunes y tipos", () => {
    const n = crear.nota({ x: 0, y: 0 }, 3, "", undefined, op);
    expect(n).toMatchObject({ type: "shape", shape: "rect", role: "nota", width: 220, height: 160, x: -110, y: -80,
      rotation: 0, zIndex: 3, opacity: 1, locked: false, version: 1, createdAt: AHORA, updatedAt: AHORA, text: [] });
    expect(String(n.id)).toMatch(/^sticky-[0-9a-z]+-[0-9a-z]+$/);
    expect(crear.seccion({ x: 0, y: 0, width: 10, height: 10 }, undefined, op))
      .toMatchObject({ type: "frame", zIndex: -100, width: 160, height: 120, title: "Sección", role: "tray" });
    expect(crear.conector("a", "b", undefined, "e", undefined, op))
      .toMatchObject({ type: "connector", zIndex: -1, width: 0, points: [], arrowEnd: true, fromPort: "e" });
    expect(crear.conector("a", "b", undefined, undefined, undefined, op)).not.toHaveProperty("toPort");
    const t = crear.textoLibre({ x: 5, y: 6 }, 1, "Hola", medidorFalso, undefined, op);
    expect(t).toMatchObject({ type: "text", align: "center", width: 40, height: 26, lines: ["Hola"],
      style: { family: "montserrat", weight: 500, size: 20 } });
    expect(crear.figura("ellipse", { x: 0, y: 0, width: 200, height: 100 }, 2, "Hola", "drawn", medidorFalso, op).text)
      .toEqual([expect.objectContaining({ kind: "title", x: 16, y: 37, width: 168, style: { family: "montserrat", weight: 700, size: 20 } })]);
    expect(crear.tabla({ x: 0, y: 0 }, [["Sí", "Una descripción larga"]], 1, medidorFalso, op))
      .toMatchObject({ headerRow: true, rowHeight: 38, colWidths: [80, 192], height: 38 });
    expect(crear.codigo({ x: 0, y: 0 }, "a\nb", 1, undefined, op)).toMatchObject({ language: "ts", width: 240, height: 70,
      style: { family: "jetbrains-mono", weight: 500, size: 14 } });
    expect(crear.imagen({ x: 0, y: 0 }, "data:x", { width: 1040, height: 520 }, 1, undefined, op))
      .toMatchObject({ width: 520, height: 260, naturalWidth: 1040 });
    const ink = crear.tinta([{ x: 10, y: 10, p: 0.5 }, { x: 13.456, y: 20, p: 0.7, t: 5 }], 4, 4, false, undefined, op)!;
    expect(ink).toMatchObject({ x: 10, y: 10, width: expect.closeTo(3.456, 9), height: 10, size: 4, highlighter: false,
      points: [{ x: 0, y: 0, pressure: 0.5 }, { x: 3.46, y: 10, pressure: 0.7, t: 5 }] });
    expect(ink).not.toHaveProperty("color");
    expect(crear.tinta([{ x: 0, y: 0, p: 1 }], 1, 4, false)).toBeUndefined();
  });

  it("tocar fija lo compilado y ponerColor borra al vaciar", () => {
    const base: Elemento = { id: "a", type: "shape", origin: { regionId: "r" }, color: { explicit: true, fill: "#000000" } };
    const e = el.tocar(base, { x: 1 }, op);
    expect(e.origin).toEqual({ regionId: "r", pinned: true });
    expect(el.tocarSinFijar(base, { x: 1 }, op).origin).toEqual({ regionId: "r" });
    expect(el.ponerColor(base, { fill: null }, op)).not.toHaveProperty("color");
    expect(() => el.ponerColor({ id: "i", type: "ink" }, { fill: "#fff" })).toThrow(/ponerColorTinta/);
    expect(el.ponerColorTinta({ id: "i", type: "ink", color: "#fff" }, null, op)).not.toHaveProperty("color");
  });
});
