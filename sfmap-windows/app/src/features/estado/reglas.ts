
export const NIVELES_ZOOM: readonly number[] = [0.1, 0.25, 0.5, 1, 2, 4];

export const textoZoom = (zoom: number): string => `${Math.round(zoom * 100)}%`;
export const zoomNominal = (zoom: number): boolean => Math.abs(zoom - 1) < 0.005;
export const nivelActual = (zoom: number, nivel: number): boolean => Math.abs(zoom - nivel) < 0.005;

export type Sello = "guardado" | "pendiente" | "error";

export function selloDe(estado: string): Sello {
  if (estado === "error") return "error";
  if (estado === "pendiente" || estado === "guardando") return "pendiente";
  return "guardado";
}

export function resumenSello(sello: Sello, esError: boolean): string {
  if (esError || sello === "error") return "No se pudo guardar";
  return sello === "pendiente" ? "Guardando…" : "Guardado";
}

export function detalleSello(sello: Sello, esError: boolean, mensaje: string): string {
  const r = resumenSello(sello, esError);
  return mensaje ? `${r} · ${mensaje}` : r;
}

export function textoMensaje(texto: string, soloLectura: boolean): string {
  return soloLectura && texto && !texto.includes("solo lectura") ? `solo lectura · ${texto}` : texto;
}
