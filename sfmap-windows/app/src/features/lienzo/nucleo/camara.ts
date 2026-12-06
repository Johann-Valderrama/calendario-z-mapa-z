import type { Punto, Rect } from "./geometria";


export const ZOOM_MIN = 0.02;
export const ZOOM_MAX = 20;
export const ZOOM_MAX_ENCUADRE = 1.6;
export const MARGENES_UI = { izq: 74, arriba: 60, abajo: 62, pad: 40 } as const;
export type Margenes = { izq: number; arriba: number; abajo: number; pad: number };

export interface EstadoCamara { x: number; y: number; zoom: number }

export const acotarZoom = (z: number) => Math.max(ZOOM_MIN, Math.min(ZOOM_MAX, z));

export class Camara {
  x = 0;
  y = 0;
  zoom = 1;
  ancho = 1;
  alto = 1;
  alCambiar: (() => void) | null = null;

  constructor(e?: Partial<EstadoCamara>, ancho = 1, alto = 1) {
    this.ancho = ancho;
    this.alto = alto;
    if (e) this.poner(e);
  }

  get estado(): EstadoCamara { return { x: this.x, y: this.y, zoom: this.zoom }; }

  poner(e: Partial<EstadoCamara>): void {
    if (e.x !== undefined && Number.isFinite(e.x)) this.x = e.x;
    if (e.y !== undefined && Number.isFinite(e.y)) this.y = e.y;
    if (e.zoom !== undefined && Number.isFinite(e.zoom) && e.zoom > 0) this.zoom = acotarZoom(e.zoom);
    this.alCambiar?.();
  }

  tamano(ancho: number, alto: number): void {
    this.ancho = Math.max(1, ancho);
    this.alto = Math.max(1, alto);
    this.alCambiar?.();
  }

  aMundo(p: Punto): Punto {
    return { x: (p.x - this.ancho / 2) / this.zoom + this.x, y: (p.y - this.alto / 2) / this.zoom + this.y };
  }

  aPantalla(p: Punto): Punto {
    return { x: (p.x - this.x) * this.zoom + this.ancho / 2, y: (p.y - this.y) * this.zoom + this.alto / 2 };
  }

  zoomEn(pPantalla: Punto, factor: number): void {
    if (!(Number.isFinite(factor) && factor > 0)) return;
    const antes = this.aMundo(pPantalla);
    this.zoom = acotarZoom(this.zoom * factor);
    const despues = this.aMundo(pPantalla);
    this.x += antes.x - despues.x;
    this.y += antes.y - despues.y;
    this.alCambiar?.();
  }

  zoomA(z: number): void {
    this.zoomEn({ x: this.ancho / 2, y: this.alto / 2 }, z / this.zoom);
  }

  moverPantalla(dx: number, dy: number): void {
    this.x -= dx / this.zoom;
    this.y -= dy / this.zoom;
    this.alCambiar?.();
  }

  rectMundo(holgura = 0): Rect {
    const w = this.ancho / this.zoom, h = this.alto / this.zoom;
    return { x: this.x - w / 2 - holgura, y: this.y - h / 2 - holgura, width: w + 2 * holgura, height: h + 2 * holgura };
  }

  encuadrar(r: Rect, margenes: Margenes = MARGENES_UI, zoomMax = ZOOM_MAX_ENCUADRE): void {
    const { izq, arriba, abajo, pad } = margenes;
    const dispW = Math.max(1, this.ancho - pad * 2 - izq);
    const dispH = Math.max(1, this.alto - pad * 2 - arriba - abajo);
    const z = Math.max(ZOOM_MIN, Math.min(zoomMax, Math.min(dispW / Math.max(1, r.width), dispH / Math.max(1, r.height))));
    this.zoom = z;
    this.x = r.x + r.width / 2 - izq / 2 / z;
    this.y = r.y + r.height / 2 - (arriba - abajo) / 2 / z;
    this.alCambiar?.();
  }

  clonar(): Camara {
    return new Camara(this.estado, this.ancho, this.alto);
  }
}
