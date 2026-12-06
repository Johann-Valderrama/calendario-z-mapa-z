
export const ALTO_BARRA = 42;
export const AIRE = 14;
export const MARGEN = 8;

export interface Rect { x: number; y: number; w: number; h: number }
export interface CamaraBarra { x: number; y: number; zoom: number }
export interface Marco { x: number; y: number }

const aPantalla = (c: CamaraBarra, vw: number, vh: number, px: number, py: number) =>
  ({ x: (px - c.x) * c.zoom + vw / 2, y: (py - c.y) * c.zoom + vh / 2 });

export function colocarBarra(caja: Rect, cam: CamaraBarra, vw: number, vh: number, ancho: number, aireArriba = AIRE): Marco {
  const inf = aPantalla(cam, vw, vh, caja.x + caja.w / 2, caja.y + caja.h);
  const sup = aPantalla(cam, vw, vh, caja.x + caja.w / 2, caja.y);
  const arriba = sup.y - aireArriba - ALTO_BARRA;
  const abajo = inf.y + AIRE;
  const crudo = arriba > MARGEN ? arriba : (abajo + ALTO_BARRA < vh - MARGEN ? abajo : vh - 10 - ALTO_BARRA);
  const y = Math.min(Math.max(MARGEN, crudo), Math.max(MARGEN, vh - ALTO_BARRA - MARGEN));
  const x = Math.min(Math.max(MARGEN, inf.x - ancho / 2), Math.max(MARGEN, vw - ancho - MARGEN));
  return { x, y };
}

export function conservarOrigen(antes: Marco, vw: number, vh: number, ancho: number): Marco {
  return {
    x: Math.min(Math.max(MARGEN, antes.x), Math.max(MARGEN, vw - ancho - MARGEN)),
    y: Math.min(Math.max(MARGEN, antes.y), Math.max(MARGEN, vh - ALTO_BARRA - MARGEN)),
  };
}

export function colocarPanel(barra: Marco & { w: number }, ancho: number, alto: number, desdeX: number, vw: number, vh: number): Marco {
  const x = Math.min(Math.max(MARGEN, barra.x + desdeX), vw - ancho - MARGEN);
  const debajo = barra.y + ALTO_BARRA + 6;
  const arriba = barra.y - 6 - alto;
  const y = debajo + alto <= vh - MARGEN ? debajo : arriba >= MARGEN ? arriba : Math.min(MARGEN, vh - alto - MARGEN);
  return { x, y };
}
