
export const ANCHO_POR_DEFECTO = 300;
export const ANCHO_MIN = 220;
export const ANCHO_MAX = 480;
export const clampAncho = (w: number): number => Math.min(ANCHO_MAX, Math.max(ANCHO_MIN, w));

const leer = (clave: string): string | null => {
  try { return localStorage.getItem(clave); } catch { return null; }
};
const escribir = (clave: string, valor: string): void => {
  try { localStorage.setItem(clave, valor); } catch { }
};

export function leerAncho(): number {
  const n = Number(leer("anchoLateral"));
  return Number.isFinite(n) && n > 0 ? clampAncho(n) : ANCHO_POR_DEFECTO;
}
export const guardarAncho = (w: number): void => escribir("anchoLateral", String(Math.round(w)));

export const leerUltima = (): string | null => leer("sfmap.ultima");
export const guardarUltima = (id: string): void => escribir("sfmap.ultima", id);
export const leerUltimaDe = (espacio: string): string | null => leer(`sfmap.ultima.${espacio}`);
export const guardarUltimaDe = (espacio: string, id: string): void => escribir(`sfmap.ultima.${espacio}`, id);
