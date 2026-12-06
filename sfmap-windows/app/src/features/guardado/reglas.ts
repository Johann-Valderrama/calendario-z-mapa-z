import { ErrorBiblioteca } from "../biblioteca";

export const DEBOUNCE_MS = 600;
export const LENTO_MS = 400;
export const SONDEO_MS = 4000;
export const TOPE_CIERRE_MS = 10_000;

export type EstadoVisible = "guardado" | "pendiente" | "guardando" | "error";

export function debeRecargar(remota: number | null, local: number, sucio: boolean, guardando: boolean, manoOcupada: boolean): boolean {
  if (remota === null || !Number.isFinite(remota)) return false;
  return remota > local && !sucio && !guardando && !manoOcupada;
}

export function causaDe(e: unknown): string {
  if (e instanceof ErrorBiblioteca) {
    if (e.codigo === "conflicto") return "el lienzo cambió en otro sitio; recárgalo con Ctrl+R antes de guardar";
    return e.message;
  }
  if (e instanceof Error) return e.message;
  if (e && typeof e === "object" && "mensaje" in e) return String((e as { mensaje: unknown }).mensaje);
  return String(e);
}

export const esSoloLectura = (e: unknown): boolean => e instanceof ErrorBiblioteca && e.codigo === "solo_lectura";
export const esConflicto = (e: unknown): boolean => e instanceof ErrorBiblioteca && e.codigo === "conflicto";
