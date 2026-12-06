import { el, num, type Elemento, type Json } from "../modelo";


export interface Celda { f: number; c: number; texto: string; x: number; ancho: number }

export interface GeometriaTabla {
  filas: string[][];
  cols: number;
  anchos: number[];
  altoFila: number;
  encabezado: boolean;
  lineasY: number[];
  lineasX: number[];
}

const esLista = (v: Json | undefined): v is Json[] => Array.isArray(v);

export function geometriaTabla(e: Elemento): GeometriaTabla | null {
  const crudas = esLista(e.cells) ? e.cells : [];
  if (crudas.length === 0) return null;
  const filas = crudas.map((f) => (esLista(f) ? f.map((c) => (typeof c === "string" ? c : "")) : []));
  const cols = Math.max(...filas.map((f) => f.length));
  const ancho = el.ancho(e);

  let anchos = esLista(e.colWidths)
    ? e.colWidths.map((v) => num(v)).filter((v): v is number => v !== undefined)
    : [];
  if (anchos.length < cols) anchos = Array.from({ length: cols }, () => ancho / cols);
  const escala = ancho / Math.max(1, anchos.reduce((a, b) => a + b, 0));
  anchos = anchos.map((a) => a * escala);

  const altoFila = num(e.rowHeight) ?? el.alto(e) / filas.length;
  const x0 = el.x(e), y0 = el.y(e);
  const lineasY: number[] = [];
  for (let i = 1; i < Math.max(1, filas.length); i++) lineasY.push(y0 + i * altoFila);
  const lineasX: number[] = [];
  let x = x0;
  for (let i = 0; i < Math.max(0, cols - 1); i++) { x += anchos[i]; lineasX.push(x); }

  return { filas, cols, anchos, altoFila, encabezado: e.headerRow === true, lineasY, lineasX };
}

export function celdasDe(e: Elemento, g: GeometriaTabla): Celda[] {
  const out: Celda[] = [];
  g.filas.forEach((fila, f) => {
    let cx = el.x(e);
    fila.forEach((texto, c) => {
      const w = c < g.anchos.length ? g.anchos[c] : 0;
      out.push({ f, c, texto, x: cx, ancho: w });
      cx += w;
    });
  });
  return out;
}

export const baseDeFila = (e: Elemento, g: GeometriaTabla, f: number, tamano: number) =>
  el.y(e) + f * g.altoFila + g.altoFila / 2 + tamano * 0.35;
