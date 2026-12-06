import type { Lienzo } from "../lienzo";
import type { Elemento } from "../modelo";

export interface Ganchos {
  editarTexto?(l: Lienzo, id: string): void;
  remaquetar?(e: Elemento): Elemento;
  permiteEnlace?(liga: string | undefined): boolean;
  abrirEnlace?(l: Lienzo, liga: string): void;
}

const ganchos = new WeakMap<Lienzo, Ganchos>();

export function ponerGanchos(l: Lienzo, g: Ganchos): () => void {
  const previo = ganchos.get(l) ?? {};
  ganchos.set(l, { ...previo, ...g });
  return () => {
    const actual = { ...(ganchos.get(l) ?? {}) } as Record<string, unknown>;
    for (const k of Object.keys(g)) if (actual[k] === (g as Record<string, unknown>)[k]) delete actual[k];
    ganchos.set(l, actual as Ganchos);
  };
}

export const ganchosDe = (l: Lienzo): Ganchos => ganchos.get(l) ?? {};

export function pedirEdicion(l: Lienzo, id: string): void { ganchosDe(l).editarTexto?.(l, id); }

export const remaquetar = (l: Lienzo, e: Elemento): Elemento => ganchosDe(l).remaquetar?.(e) ?? e;

export function ligaAlClic(l: Lienzo, e: Elemento): string | null {
  const liga = typeof e.link === "string" ? e.link : undefined;
  const g = ganchosDe(l);
  if (e.openOnClick !== true || !liga || !g.permiteEnlace?.(liga)) return null;
  return liga;
}
