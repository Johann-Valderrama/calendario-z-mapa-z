import type { Rect } from "../lienzo";


export type ClaseHerramienta = "puntero" | "mano" | "toque" | "arrastre" | "flecha" | "tinta" | "goma";

export interface DefHerramienta {
  id: string;
  nombre: string;
  rotulo: string;
  tecla: string;
  icono: string;
  clase: ClaseHerramienta;
  orden: number;
}

const def = (orden: number, id: string, nombre: string, icono: string, clase: ClaseHerramienta, tecla = "", rotulo = nombre): DefHerramienta =>
  ({ id, nombre, rotulo, tecla, icono, clase, orden });

export const HERRAMIENTAS: readonly DefHerramienta[] = [
  def(0, "seleccionar", "Seleccionar", "cursor", "puntero", "V", "Selección"),
  def(1, "pan", "Mano", "mano", "mano", "H"),
  def(2, "sticky", "Nota", "nota", "toque", "N"),
  def(3, "text", "Texto", "textoT", "arrastre", "L"),
  def(4, "rect", "Rectángulo", "cuadrado", "arrastre", "R", "Caja"),
  def(5, "ellipse", "Círculo", "circulo", "arrastre", "O"),
  def(6, "triangle", "Triángulo", "triangulo", "arrastre"),
  def(7, "diamond", "Rombo", "rombo", "arrastre"),
  def(8, "star", "Estrella", "estrella", "arrastre"),
  def(9, "pill", "Píldora", "pildora", "arrastre"),
  def(10, "hexagon", "Hexágono", "hexagono", "arrastre"),
  def(11, "arrow", "Flecha", "flechaFigura", "arrastre"),
  def(12, "section", "Sección", "seccion", "arrastre", "S"),
  def(13, "connector", "Flecha con codos", "flecha:codos", "flecha", "C", "Codos"),
  def(14, "connector-recta", "Flecha recta", "flecha:recta", "flecha", "", "Recta"),
  def(15, "connector-curva", "Flecha curva", "flecha:curva", "flecha", "", "Curva"),
  def(16, "pen", "Lápiz", "lapiz", "tinta", "P"),
  def(17, "highlighter", "Marcador", "marcador", "tinta", "M"),
  def(18, "eraser", "Goma", "goma", "goma", "E"),
  def(19, "table", "Tabla", "tabla", "toque"),
  def(20, "image", "Imagen", "imagen", "puntero"),
  def(21, "embed", "Embed", "embed", "toque"),
  def(22, "code", "Código", "codigo", "toque"),
];

export const defDe = (id: string): DefHerramienta | undefined => HERRAMIENTAS.find((h) => h.id === id);

export const GRUPOS: readonly { id: string; items: readonly string[] }[] = [
  { id: "puntero", items: ["seleccionar", "pan"] },
  { id: "nota", items: ["sticky"] },
  { id: "texto", items: ["text"] },
  { id: "formas", items: ["rect", "ellipse", "triangle", "diamond", "star", "pill", "hexagon", "arrow"] },
  { id: "conector", items: ["connector", "connector-recta", "connector-curva"] },
  { id: "seccion", items: ["section"] },
  { id: "tinta", items: ["pen", "highlighter", "eraser"] },
  { id: "insertar", items: ["table", "image", "embed", "code"] },
];

export const deArrastre = (id: string) => defDe(id)?.clase === "arrastre";
export const deToque = (id: string) => defDe(id)?.clase === "toque";

export const textoGlobo = (nombre: string, variantes: number) => nombre + (variantes > 1 ? `  ·  ${variantes} variantes` : "");

export const normalizar = (a: { x: number; y: number }, b: { x: number; y: number }): Rect =>
  ({ x: Math.min(a.x, b.x), y: Math.min(a.y, b.y), width: Math.abs(b.x - a.x), height: Math.abs(b.y - a.y) });

export function cajaDeCreacion(id: string, arrastrada: Rect, inicio: { x: number; y: number }): Rect {
  const chico = arrastrada.width < 12 || arrastrada.height < 12;
  if (!chico) return arrastrada;
  return id === "text"
    ? { x: inicio.x, y: inicio.y, width: 420, height: 60 }
    : { x: inicio.x - 90, y: inicio.y - 60, width: 180, height: 120 };
}
