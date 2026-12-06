type Almacen = Pick<Storage, "getItem" | "setItem">;
const almacen = (): Almacen | null => { try { return localStorage; } catch { return null; } };

const CLAVE = { anchoDoc: "sfmap.anchoDoc", anchoHTML: "sfmap.anchoHTML", docEscala: "sfmap.docEscala" } as const;

function leerNumero(clave: string, a: Almacen | null): number {
  try { const v = Number(a?.getItem(clave)); return Number.isFinite(v) ? v : 0; } catch { return 0; }
}
function escribir(clave: string, v: number, a: Almacen | null): void {
  try { a?.setItem(clave, String(v)); } catch { }
}

const redondear2 = (v: number) => Math.round(v * 100) / 100;

export const ANCHO_DOC_DEFECTO = 820;

export function leerAnchoDoc(a: Almacen | null = almacen()): number {
  const g = leerNumero(CLAVE.anchoDoc, a);
  return g >= 600 ? Math.min(1100, g) : ANCHO_DOC_DEFECTO;
}
export const guardarAnchoDoc = (v: number, a: Almacen | null = almacen()): void => escribir(CLAVE.anchoDoc, v, a);

export function anchoHtml(pedido: number, raiz: number): number {
  return Math.min(Math.max(280, raiz - 360), Math.max(320, pedido));
}

export function leerAnchoHtml(raiz: number, a: Almacen | null = almacen()): number {
  const g = leerNumero(CLAVE.anchoHTML, a);
  return anchoHtml(g > 0 ? g : raiz * 0.56, raiz);
}
export const guardarAnchoHtml = (v: number, a: Almacen | null = almacen()): void => escribir(CLAVE.anchoHTML, v, a);

export function anchoDesde(xVentana: number, anchoRaiz: number, escalaUI: number): number {
  return Math.min(1100, Math.max(320, (anchoRaiz * escalaUI - xVentana) / escalaUI));
}

export function leerEscalaDoc(a: Almacen | null = almacen()): number {
  const g = leerNumero(CLAVE.docEscala, a);
  return g > 0 ? Math.min(1.8, Math.max(0.7, g)) : 1;
}
export const guardarEscalaDoc = (v: number, a: Almacen | null = almacen()): void => escribir(CLAVE.docEscala, v, a);

export function escalar(actual: number, paso: number): number {
  return paso === 0 ? 1 : Math.min(1.8, Math.max(0.7, redondear2(actual + 0.1 * paso)));
}
