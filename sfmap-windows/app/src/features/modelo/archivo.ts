import { esObjeto, lista, num, serializarJson, texto, type Json, type JsonObjeto } from "./json";
import { CLAVES_SANEADAS, ENTEROS_ELEMENTO, PREFIJOS_LINK, SCHEMA_VERSION, VERSION_ENVOLTORIO } from "./reglas";
import type { Documento, Elemento, Envoltorio } from "./tipos";
import { bytesUtf8, revisarImagen, validarEnvoltorio, type OpcionesValidar } from "./validar";


export class ErrorSfmap extends Error {
  constructor(motivo: string, readonly elemento?: string) {
    super(elemento ? `${motivo} (elemento ${elemento})` : motivo);
  }
}

function exigir(j: Json, bytes: number | undefined, op?: OpcionesValidar): asserts j is Envoltorio {
  const r = validarEnvoltorio(j, bytes, op);
  if (!r.ok) throw new ErrorSfmap(r.motivo, r.elemento);
}

export function parse(textoArchivo: string, op?: OpcionesValidar): Envoltorio {
  const bytes = bytesUtf8(textoArchivo);
  if (bytes > (op?.limiteBytes ?? 128 * 1024 * 1024)) throw new ErrorSfmap("El archivo supera 128 MB");
  let j: Json;
  try {
    j = JSON.parse(textoArchivo) as Json;
  } catch (err) {
    throw new ErrorSfmap(`JSON inválido: ${(err as Error).message}`);
  }
  exigir(j, bytes, op);
  return j;
}

export function serialize(v: Envoltorio | Documento | JsonObjeto): string {
  return serializarJson(normalizar(v));
}

function enteroDe(v: Json): number {
  const n = num(v);
  return n !== undefined && Number.isFinite(n) ? Math.round(n) : 1;
}

function normalizarDocumento(d: JsonObjeto): JsonObjeto {
  const els = lista(d.elements);
  const r: JsonObjeto = { ...d, schemaVersion: SCHEMA_VERSION };
  if (els) {
    r.elements = els.map((e) => {
      if (!esObjeto(e)) return e;
      let o = e;
      for (const k of ENTEROS_ELEMENTO) {
        const v = e[k];
        if (v !== undefined && !(typeof v === "number" && Number.isInteger(v))) {
          o = o === e ? { ...e } : o;
          o[k] = enteroDe(v);
        }
      }
      return o;
    });
  }
  return r;
}

function normalizar(v: JsonObjeto): JsonObjeto {
  if ("format" in v || esObjeto(v.document)) {
    const r: JsonObjeto = { ...v, version: VERSION_ENVOLTORIO };
    if (esObjeto(v.document)) r.document = normalizarDocumento(v.document);
    return r;
  }
  return "elements" in v ? normalizarDocumento(v) : v;
}


export const documentoNuevo = (): Documento => ({ schemaVersion: SCHEMA_VERSION, elements: [] });

export const elementos = (d: Documento): Elemento[] => (lista(d.elements) ?? []).filter(esObjeto) as Elemento[];

export function conElementos(d: Documento, els: Elemento[], camara?: { x: number; y: number; zoom: number }): Documento {
  const r: Documento = { ...d, schemaVersion: SCHEMA_VERSION, elements: els };
  if (camara) r.camera = { ...camara };
  return r;
}

export function reemplazarElemento(d: Documento, nuevo: Elemento): Documento {
  const els = lista(d.elements) ?? [];
  const i = els.findIndex((e) => esObjeto(e) && e.id === nuevo.id);
  if (i < 0) throw new ErrorSfmap(`No hay elemento con id ${JSON.stringify(nuevo.id)} en el documento`);
  const copia = els.slice();
  copia[i] = nuevo;
  return { ...d, elements: copia };
}


export function sanear(j: Json): { valor: Json; enlacesOmitidos: number } {
  if (Array.isArray(j)) {
    let n = 0;
    const v = j.map((x) => { const r = sanear(x); n += r.enlacesOmitidos; return r.valor; });
    return { valor: v, enlacesOmitidos: n };
  }
  if (esObjeto(j)) {
    const v: JsonObjeto = {};
    let n = 0;
    for (const [k, x] of Object.entries(j)) {
      if (k === "link" && typeof x === "string" && !PREFIJOS_LINK.some((p) => x.startsWith(p))) { n++; continue; }
      if (k === "openOnClick") { v[k] = false; continue; }
      if ((CLAVES_SANEADAS as readonly string[]).includes(k)) continue;
      const r = sanear(x);
      v[k] = r.valor;
      n += r.enlacesOmitidos;
    }
    return { valor: v, enlacesOmitidos: n };
  }
  return { valor: j, enlacesOmitidos: 0 };
}

export interface Importado {
  nombre: string;
  documento: Documento;
  plantilla: boolean;
  enlacesOmitidos: number;
}

export function importar(textoArchivo: string, op?: OpcionesValidar): Importado {
  const env = parse(textoArchivo, op);
  const limpio = sanear(env.document);
  return {
    nombre: texto(env.name) ?? "Lienzo importado",
    documento: limpio.valor as Documento,
    plantilla: env.kind === "template",
    enlacesOmitidos: limpio.enlacesOmitidos,
  };
}

export function exportar(nombre: string, documento: Documento, plantilla: boolean, op?: OpcionesValidar): { texto: string; enlacesOmitidos: number } {
  for (const e of elementos(documento)) {
    if (e.type === "image" && (typeof e.src !== "string" || revisarImagen(e.src) === "externa")) {
      throw new ErrorSfmap("Hay una imagen sin incrustar: conviértela a data:image/png;base64 antes de exportar", texto(e.id));
    }
  }
  const limpio = sanear(documento);
  const env: Envoltorio = {
    format: "sfmap", version: VERSION_ENVOLTORIO, kind: plantilla ? "template" : "canvas",
    name: nombre, document: limpio.valor as Documento,
  };
  const salida = serialize(env);
  parse(salida, op);
  return { texto: salida, enlacesOmitidos: limpio.enlacesOmitidos };
}
