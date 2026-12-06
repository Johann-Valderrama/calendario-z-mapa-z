import { el, type Elemento } from "../../modelo";
import { Camara } from "./camara";
import { inflar, unionDe, type Rect } from "./geometria";
import { cajaVisual } from "./hittest";
import { CacheImagenes } from "./imagenes";
import { dibujarEscena, type EstadisticasCuadro } from "./render";


export const TOPE_PIXELES = 80_000_000;

export interface OpcionesRender {
  zoom?: number;
  escala?: number;
  rect?: Rect;
  margen?: number;
  tema?: unknown;
  colorFondo?: string;
  detalle?: boolean;
  imagenes?: CacheImagenes;
}

export interface ImagenRender {
  canvas: HTMLCanvasElement;
  rect: Rect;
  zoom: number;
  escala: number;
  estadisticas: EstadisticasCuadro;
}

export class ErrorRender extends Error {}

export async function renderizarAImagen(elementos: readonly Elemento[], op: OpcionesRender = {}): Promise<ImagenRender> {
  const zoom = op.zoom ?? 1, escala = op.escala ?? 1;
  const rect = op.rect ?? (() => {
    const u = unionDe(elementos.map((e) => cajaVisual(e)));
    if (!u) throw new ErrorRender("No hay nada que exportar: la pagina esta vacia");
    return inflar(u, op.margen ?? 48);
  })();
  const anchoCss = Math.max(1, Math.ceil(rect.width * zoom)), altoCss = Math.max(1, Math.ceil(rect.height * zoom));
  const w = Math.ceil(anchoCss * escala), h = Math.ceil(altoCss * escala);
  if (w * h > TOPE_PIXELES) throw new ErrorRender(`La imagen seria de ${w}x${h} px: demasiado grande para exportar`);

  if (typeof document !== "undefined" && document.fonts) await document.fonts.ready;
  const propia = !op.imagenes;
  const imagenes = op.imagenes ?? new CacheImagenes();
  await imagenes.precargar(elementos.filter((e) => el.tipo(e) === "image" && typeof e.src === "string").map((e) => e.src as string));

  const canvas = document.createElement("canvas");
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new ErrorRender("No hay contexto 2D para exportar");
  const cam = new Camara({ x: rect.x + rect.width / 2, y: rect.y + rect.height / 2, zoom }, anchoCss, altoCss);
  cam.zoom = zoom;
  const porId = new Map(elementos.map((e) => [el.id(e), e] as const));
  const estadisticas = dibujarEscena(ctx, {
    elementos, camara: cam, dpr: escala, tema: op.tema, detalle: op.detalle ?? false, exportando: true,
    editandoId: null, imagenes, porId: (id) => porId.get(id), redibujar: () => {}, lienzo: null, colorFondo: op.colorFondo,
  });
  if (propia) imagenes.liberar();
  return { canvas, rect, zoom, escala, estadisticas };
}

export function aPng(canvas: HTMLCanvasElement): Promise<Blob> {
  return new Promise((ok, fallo) => canvas.toBlob((b) => (b ? ok(b) : fallo(new ErrorRender("toBlob no devolvio nada"))), "image/png"));
}
