import type { Lienzo, SesionPagina } from "../lienzo";

export const ESPERA_CAMARA_MS = 400;
const clave = (id: string) => `sfmap.camara.${id}`;

export interface CamaraRecordada { x: number; y: number; zoom: number }
export interface Almacen { getItem(k: string): string | null; setItem(k: string, v: string): void }

const local = (): Almacen | null => { try { return localStorage; } catch { return null; } };

export function leerCamara(id: string | null, a: Almacen | null = local()): CamaraRecordada | null {
  if (!id || !a) return null;
  try {
    const v = JSON.parse(a.getItem(clave(id)) ?? "null") as unknown;
    if (!Array.isArray(v) || v.length !== 3 || !v.every((n) => typeof n === "number" && Number.isFinite(n)) || v[2] <= 0) return null;
    return { x: v[0], y: v[1], zoom: v[2] };
  } catch {
    return null;
  }
}

export function escribirCamara(id: string, c: CamaraRecordada, a: Almacen | null = local()): void {
  try { a?.setItem(clave(id), JSON.stringify([c.x, c.y, c.zoom])); } catch { }
}

export function activarCamaraRecordada(lienzo: Lienzo, sesion: SesionPagina, a: Almacen | null = local(), espera = ESPERA_CAMARA_MS): () => void {
  const original = sesion.ponerCamaraInicial.bind(sesion);
  sesion.ponerCamaraInicial = (doc) => {
    const r = leerCamara(sesion.id, a);
    if (r) lienzo.camara.poner(r); else original(doc);
  };
  let pendiente: { id: string; c: CamaraRecordada } | null = null;
  let timer: ReturnType<typeof setTimeout> | null = null;
  const vaciar = () => {
    if (timer) { clearTimeout(timer); timer = null; }
    if (pendiente) { escribirCamara(pendiente.id, pendiente.c, a); pendiente = null; }
  };
  const quitar = lienzo.on("camara", () => {
    const id = sesion.id;
    if (!id) return;
    if (pendiente && pendiente.id !== id) vaciar();
    const { x, y, zoom } = lienzo.camara;
    pendiente = { id, c: { x, y, zoom } };
    if (timer) clearTimeout(timer);
    timer = setTimeout(vaciar, espera);
  });
  window.addEventListener("pagehide", vaciar);
  return () => {
    quitar();
    window.removeEventListener("pagehide", vaciar);
    vaciar();
    sesion.ponerCamaraInicial = original;
  };
}
