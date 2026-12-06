import type { JsonObjeto } from "./json";
import { estiloJson } from "./elemento";
import type { Elemento, EstiloTexto } from "./tipos";


export const PAD = 16;
export const STICKY_W = 220;
export const STICKY_H = 160;
export const SALTO = 90;

export const ESTILO_NOTA: EstiloTexto = { family: "montserrat", weight: 500, size: 18 };
export const ESTILO_TEXTO: EstiloTexto = { family: "montserrat", weight: 500, size: 20 };
export const ESTILO_FIGURA: EstiloTexto = { family: "montserrat", weight: 700, size: 20 };
export const ESTILO_TABLA: EstiloTexto = { family: "montserrat", weight: 500, size: 15 };
export const ESTILO_CODIGO: EstiloTexto = { family: "jetbrains-mono", weight: 500, size: 14 };

export interface Medidor {
  cortar(texto: string, estilo: EstiloTexto, maxAncho: number): { lineas: string[]; ancho: number; alto: number };
  ajustar(texto: string, estilo: EstiloTexto, caja: { maxAncho: number; maxAlto: number; minTamano?: number }):
    { lineas: string[]; alto: number; tamano: number };
  medir(texto: string, estilo: EstiloTexto): number;
}

export interface Punto { x: number; y: number }
export interface Caja { x: number; y: number; width: number; height: number }
export interface OpcionesCrear { ahora?: number }

let contador = 0;
export function nuevoId(prefijo: string, ahora = Date.now()): string {
  contador += 1;
  return `${prefijo}-${Math.trunc(ahora).toString(36)}-${contador.toString(36)}`;
}

function base(idEl: string, tipo: string, r: Caja, z: number, ahora: number): JsonObjeto {
  return {
    id: idEl, type: tipo, x: r.x, y: r.y, width: r.width, height: r.height,
    rotation: 0, zIndex: z, opacity: 1, locked: false, version: 1,
    createdAt: ahora, updatedAt: ahora,
  };
}

const ahoraDe = (op?: OpcionesCrear) => op?.ahora ?? Date.now();

function parteLigada(anchoEl: number, altoEl: number, txt: string, m: Medidor, estilo = ESTILO_FIGURA): JsonObjeto {
  const inner = Math.max(20, anchoEl - PAD * 2);
  const r = m.ajustar(txt, estilo, { maxAncho: inner, maxAlto: Math.max(20, altoEl - PAD * 2), minTamano: 11 });
  return {
    kind: "title", text: txt, lines: r.lineas,
    x: PAD, y: Math.max(PAD, (altoEl - r.alto) / 2), width: inner, height: r.alto,
    style: estiloJson({ ...estilo, size: r.tamano }),
  };
}

export function nota(w: Punto, z: number, txt = "", m?: Medidor, op?: OpcionesCrear): Elemento {
  const ahora = ahoraDe(op);
  const o = base(nuevoId("sticky", ahora), "shape",
    { x: w.x - STICKY_W / 2, y: w.y - STICKY_H / 2, width: STICKY_W, height: STICKY_H }, z, ahora);
  o.shape = "rect";
  o.role = "nota";
  if (txt) {
    if (!m) throw new Error("nota con texto necesita un Medidor para cortar las lineas.");
    const inner = STICKY_W - PAD * 2;
    const r = m.ajustar(txt, ESTILO_NOTA, { maxAncho: inner, maxAlto: STICKY_H - PAD * 2 });
    o.text = [{
      kind: "title", text: txt, lines: r.lineas, x: PAD, y: PAD,
      width: inner, height: r.alto, style: estiloJson({ ...ESTILO_NOTA, size: r.tamano }),
    }];
  } else {
    o.text = [];
  }
  return o as Elemento;
}

export function textoLibre(w: Punto, z: number, txt: string, m: Medidor, maxAncho?: number, op?: OpcionesCrear): Elemento {
  const ahora = ahoraDe(op);
  const columna = Math.max(40, maxAncho ?? 520);
  const r = m.cortar(txt, ESTILO_TEXTO, columna);
  const w0 = maxAncho !== undefined ? Math.ceil(columna) : Math.max(40, Math.ceil(r.ancho));
  const o = base(nuevoId("text", ahora), "text",
    { x: w.x, y: w.y, width: w0, height: Math.max(24, Math.ceil(r.alto)) }, z, ahora);
  o.text = txt;
  o.lines = r.lineas;
  o.style = estiloJson(ESTILO_TEXTO);
  o.align = "center";
  return o as Elemento;
}

export function figura(kind: string, r: Caja, z: number, txt = "", rolFigura = "drawn", m?: Medidor, op?: OpcionesCrear): Elemento {
  const ahora = ahoraDe(op);
  const o = base(nuevoId(kind, ahora), "shape", r, z, ahora);
  o.shape = kind;
  o.role = rolFigura;
  o.text = [];
  if (txt) {
    if (!m) throw new Error("figura con texto necesita un Medidor para cortar las lineas.");
    o.text = [parteLigada(r.width, r.height, txt, m)];
  }
  return o as Elemento;
}

export function seccion(r: Caja, tituloSec = "Sección", op?: OpcionesCrear): Elemento {
  const ahora = ahoraDe(op);
  const o = base(nuevoId("section", ahora), "frame",
    { x: r.x, y: r.y, width: Math.max(160, r.width), height: Math.max(120, r.height) }, -100, ahora);
  o.title = tituloSec;
  o.role = "tray";
  return o as Elemento;
}

export function tabla(w: Punto, celdas: string[][], z: number, m: Medidor, op?: OpcionesCrear): Elemento {
  const ahora = ahoraDe(op);
  const cols = celdas.length ? Math.max(...celdas.map((f) => f.length)) : 1;
  const anchos: number[] = [];
  for (let c = 0; c < cols; c++) {
    let mx = 0;
    for (const fila of celdas) if (c < fila.length) mx = Math.max(mx, m.medir(fila[c], ESTILO_TABLA));
    anchos.push(Math.min(320, Math.max(80, Math.ceil(mx) + 24)));
  }
  const ancho = anchos.reduce((a, b) => a + b, 0);
  const altoFila = 38;
  const alto = celdas.length * altoFila;
  const o = base(nuevoId("table", ahora), "table",
    { x: w.x - ancho / 2, y: w.y - alto / 2, width: ancho, height: alto }, z, ahora);
  o.cells = celdas;
  o.headerRow = true;
  o.colWidths = anchos;
  o.rowHeight = altoFila;
  o.style = estiloJson(ESTILO_TABLA);
  return o as Elemento;
}

export function codigo(w: Punto, fuente: string, z: number, lenguaje = "ts", op?: OpcionesCrear): Elemento {
  const ahora = ahoraDe(op);
  const ls = fuente.split("\n");
  const masLarga = Math.max(...ls.map((l) => [...l].length));
  const ancho = Math.min(680, Math.max(240, masLarga * ESTILO_CODIGO.size * 0.6 + 28));
  const alto = Math.max(70, ls.length * ESTILO_CODIGO.size * 1.5 + 28);
  const o = base(nuevoId("code", ahora), "code",
    { x: w.x - ancho / 2, y: w.y - alto / 2, width: ancho, height: alto }, z, ahora);
  o.code = fuente;
  o.language = lenguaje;
  o.style = estiloJson(ESTILO_CODIGO);
  return o as Elemento;
}

export function embed(w: Punto, url: string, z: number, op?: OpcionesCrear): Elemento {
  const ahora = ahoraDe(op);
  const o = base(nuevoId("embed", ahora), "embed", { x: w.x - 320, y: w.y - 200, width: 640, height: 400 }, z, ahora);
  o.url = url;
  o.interactive = false;
  return o as Elemento;
}

export function imagen(w: Punto, src: string, natural: { width: number; height: number }, z: number, alt?: string, op?: OpcionesCrear): Elemento {
  const ahora = ahoraDe(op);
  const escala = Math.min(1, 520 / Math.max(natural.width, natural.height));
  const ww = Math.round(natural.width * escala), hh = Math.round(natural.height * escala);
  const o = base(nuevoId("img", ahora), "image", { x: w.x - ww / 2, y: w.y - hh / 2, width: ww, height: hh }, z, ahora);
  o.src = src;
  o.naturalWidth = natural.width;
  o.naturalHeight = natural.height;
  if (alt !== undefined) o.alt = alt;
  return o as Elemento;
}

export function conector(desde: string, hasta: string, z = -1, puertoDesde?: string, puertoHasta?: string, op?: OpcionesCrear): Elemento {
  const ahora = ahoraDe(op);
  const o = base(nuevoId("conn", ahora), "connector", { x: 0, y: 0, width: 0, height: 0 }, z, ahora);
  o.fromId = desde;
  o.toId = hasta;
  o.points = [];
  o.arrowEnd = true;
  if (puertoDesde !== undefined) o.fromPort = puertoDesde;
  if (puertoHasta !== undefined) o.toPort = puertoHasta;
  return o as Elemento;
}

export interface PuntoTinta { x: number; y: number; p: number; tiltX?: number; tiltY?: number; t?: number }

const redondear = (v: number, d: number) => Math.round(v * 10 ** d) / 10 ** d;

export function tinta(pts: PuntoTinta[], z: number, grosor: number, marcador: boolean, color?: string, op?: OpcionesCrear): Elemento | undefined {
  if (pts.length < 2) return undefined;
  const ahora = ahoraDe(op);
  const minX = Math.min(...pts.map((q) => q.x)), minY = Math.min(...pts.map((q) => q.y));
  const o = base(nuevoId("ink", ahora), "ink", {
    x: minX, y: minY,
    width: Math.max(...pts.map((q) => q.x)) - minX, height: Math.max(...pts.map((q) => q.y)) - minY,
  }, z, ahora);
  o.points = pts.map((q) => {
    const p: JsonObjeto = { x: redondear(q.x - minX, 2), y: redondear(q.y - minY, 2), pressure: q.p };
    const ix = q.tiltX ?? 0, iy = q.tiltY ?? 0;
    if (ix !== 0 || iy !== 0) { p.tiltX = ix; p.tiltY = iy; }
    if (q.t !== undefined && q.t >= 0) p.t = q.t;
    return p;
  });
  o.size = grosor;
  o.highlighter = marcador;
  if (color !== undefined) o.color = color;
  return o as Elemento;
}
