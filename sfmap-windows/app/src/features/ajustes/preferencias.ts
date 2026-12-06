import type { ModoFondo } from "../tema";
import type { ModoTema } from "./reglas";


const CLAVE = { minimapa: "sfmap.minimapa", tema: "sfmap.tema", fondo: "sfmap.fondo" } as const;

type Almacen = Pick<Storage, "getItem" | "setItem" | "removeItem">;
const almacen = (): Almacen | null => { try { return localStorage; } catch { return null; } };

function leer(clave: string, a: Almacen | null = almacen()): string | null {
  try { return a?.getItem(clave) ?? null; } catch { return null; }
}
function escribir(clave: string, valor: string | null, a: Almacen | null = almacen()): void {
  try { if (valor === null) a?.removeItem(clave); else a?.setItem(clave, valor); } catch { }
}

export const leerMinimapa = (a?: Almacen | null): boolean => leer(CLAVE.minimapa, a) !== "false";
export const guardarMinimapa = (v: boolean, a?: Almacen | null): void => escribir(CLAVE.minimapa, String(v), a);

export function leerTema(a?: Almacen | null): ModoTema {
  const v = leer(CLAVE.tema, a);
  return v === "claro" || v === "oscuro" ? v : "sistema";
}
export const guardarTema = (m: ModoTema, a?: Almacen | null): void => escribir(CLAVE.tema, m === "sistema" ? null : m, a);

export function leerFondo(a?: Almacen | null): ModoFondo {
  const v = leer(CLAVE.fondo, a);
  return v === "liso" || v === "cuadricula" ? v : "puntos";
}
export const guardarFondo = (f: ModoFondo, a?: Almacen | null): void => escribir(CLAVE.fondo, f, a);
