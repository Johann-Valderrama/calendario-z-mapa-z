import { el, type Elemento } from "../modelo";

export interface Caja { x: number; y: number; width: number; height: number }
export const MIN_RECORTE = 12;

const enteraFraccion = (): Caja => ({ x: 0, y: 0, width: 1, height: 1 });

export function recorteDe(e: Elemento): Caja {
  const c = e.crop;
  if (c && typeof c === "object" && !Array.isArray(c)) {
    const w = Number(c.w), h = Number(c.h);
    if (Number.isFinite(w) && Number.isFinite(h) && w > 0 && h > 0) {
      return { x: Number(c.x) || 0, y: Number(c.y) || 0, width: w, height: h };
    }
  }
  return enteraFraccion();
}

export function tieneRecorte(e: Elemento): boolean {
  const c = recorteDe(e);
  return c.x !== 0 || c.y !== 0 || c.width !== 1 || c.height !== 1;
}

const cajaDe = (e: Elemento): Caja => ({ x: el.x(e), y: el.y(e), width: el.ancho(e), height: el.alto(e) });

export function interseccion(a: Caja, b: Caja): Caja | null {
  const x0 = Math.max(a.x, b.x), y0 = Math.max(a.y, b.y);
  const x1 = Math.min(a.x + a.width, b.x + b.width), y1 = Math.min(a.y + a.height, b.y + b.height);
  if (x1 < x0 || y1 < y0) return null;
  return { x: x0, y: y0, width: x1 - x0, height: y1 - y0 };
}

export function encajar(seleccion: Caja, en: Caja): Caja | null {
  const r = interseccion(seleccion, en);
  return r && r.width >= MIN_RECORTE && r.height >= MIN_RECORTE ? r : null;
}

export function aplicar(e: Elemento, seleccion: Caja): { crop: Caja; caja: Caja } | null {
  const caja = cajaDe(e);
  if (!(caja.width > 0 && caja.height > 0)) return null;
  const r = encajar(seleccion, caja);
  if (!r) return null;
  const c = recorteDe(e);
  const fx = (r.x - caja.x) / caja.width, fy = (r.y - caja.y) / caja.height;
  const fw = r.width / caja.width, fh = r.height / caja.height;
  return {
    crop: { x: c.x + fx * c.width, y: c.y + fy * c.height, width: fw * c.width, height: fh * c.height },
    caja: r,
  };
}

export function parcheRecorte(crop: Caja, caja: Caja) {
  return {
    crop: { x: crop.x, y: crop.y, w: crop.width, h: crop.height },
    x: caja.x, y: caja.y, width: caja.width, height: caja.height,
  };
}

export function parcheQuitar(e: Elemento) {
  const c = recorteDe(e);
  if (!(c.width > 0 && c.height > 0)) return { crop: undefined };
  return { crop: undefined, width: el.ancho(e) / c.width, height: el.alto(e) / c.height };
}

export class SesionRecorte {
  readonly limite: Caja;
  seleccion: Caja;
  arrastrando = false;
  private ancla: { x: number; y: number } | null = null;

  constructor(readonly id: string, caja: Caja) {
    this.limite = { ...caja };
    this.seleccion = { ...caja };
  }

  empezar(p: { x: number; y: number }): void {
    this.arrastrando = true;
    this.seleccion = { x: p.x, y: p.y, width: 0, height: 0 };
    this.ancla = { ...p };
  }

  mover(p: { x: number; y: number }): void {
    if (!this.arrastrando || !this.ancla) return;
    const a = this.ancla;
    const r = { x: Math.min(a.x, p.x), y: Math.min(a.y, p.y), width: Math.abs(p.x - a.x), height: Math.abs(p.y - a.y) };
    this.seleccion = interseccion(r, this.limite) ?? { x: r.x, y: r.y, width: 0, height: 0 };
  }

  soltar(): void {
    this.arrastrando = false;
    if (this.seleccion.width < MIN_RECORTE || this.seleccion.height < MIN_RECORTE) this.seleccion = { ...this.limite };
  }

  get recorta(): boolean {
    return Math.abs(this.seleccion.width - this.limite.width) > 1 || Math.abs(this.seleccion.height - this.limite.height) > 1;
  }
}
