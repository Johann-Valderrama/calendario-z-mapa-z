import type { Lienzo, Punto } from "../lienzo";
import { crear, type Elemento } from "../modelo";
import { medidorCanvas } from "../edicion";

export const luego = (s: number, f: () => void): void => { setTimeout(f, s * 1000); };

export function limpiar(l: Lienzo): void {
  l.cargarDocumento({ schemaVersion: 4, elements: [] });
  l.camara.poner({ x: 0, y: 0, zoom: 1 });
}

export function aVista(l: Lienzo, p: Punto): Punto { return l.camara.aPantalla(p); }

export const caja = (e: Elemento) => ({ x: Number(e.x), y: Number(e.y), width: Number(e.width), height: Number(e.height) });
export const centroCaja = (e: Elemento): Punto => { const c = caja(e); return { x: c.x + c.width / 2, y: c.y + c.height / 2 }; };

export function figura(kind: string, r: { x: number; y: number; width: number; height: number }, z: number, texto = ""): Elemento {
  return crear.figura(kind, r, z, texto, "drawn", medidorCanvas);
}

export function cargar(l: Lienzo, els: Elemento[]): void { l.cargarDocumento({ schemaVersion: 4, elements: els }); }

export const tipo = (e: Elemento): string => String(e.type);

export const ultimo = <T>(a: readonly T[]): T | undefined => a[a.length - 1];
