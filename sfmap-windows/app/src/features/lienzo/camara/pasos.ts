import type { Punto } from "..";


export const PASO_ZOOM_TECLADO = 1.1;

export const ESCALA_PELLIZCO = 100;

export const HERRAMIENTAS_MANO: readonly string[] = ["pan", "mano"];
export const esHerramientaMano = (id: string): boolean => HERRAMIENTAS_MANO.includes(id);

export const factorPellizco = (dy: number): number => Math.exp(-dy / ESCALA_PELLIZCO);

export const factorTeclado = (dir: 1 | -1): number => (dir > 0 ? PASO_ZOOM_TECLADO : 1 / PASO_ZOOM_TECLADO);

export function puntoDeZoomTeclado(puntero: Punto | null, ancho: number, alto: number): Punto {
  if (puntero && puntero.x >= 0 && puntero.y >= 0 && puntero.x <= ancho && puntero.y <= alto) return puntero;
  return { x: ancho / 2, y: alto / 2 };
}
