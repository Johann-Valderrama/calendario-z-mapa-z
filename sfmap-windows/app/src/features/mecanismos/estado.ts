import { el, type Elemento } from "../modelo";
import { inicial } from "./mecanismo";

const valores = new Map<string, number>();
let senalado: { id: string; i: number } | null = null;

export const valor = (e: Elemento): number => valores.get(el.id(e)) ?? inicial(e);

export function poner(id: string, v: number): number {
  const acotado = Math.max(0, Math.min(1, v));
  valores.set(id, acotado);
  return acotado;
}

export function senalar(id: string | null, i: number | null): boolean {
  const nuevo = id !== null && i !== null ? { id, i } : null;
  if (nuevo?.id === senalado?.id && nuevo?.i === senalado?.i) return false;
  senalado = nuevo;
  return true;
}

export const senaladoDe = (e: Elemento): number | null => (senalado?.id === el.id(e) ? senalado.i : null);

export function limpiar(): void {
  valores.clear();
  senalado = null;
}
