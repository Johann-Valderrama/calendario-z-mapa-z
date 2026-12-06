export interface Orden {
  abrir?: string; centrar?: string; doc?: string; enfocar?: string; ficha?: string; embed?: string; zoom?: number; tareasVista?: string;
}

const CLAVES_TEXTO = ["abrir", "centrar", "doc", "enfocar", "ficha", "embed", "tareasVista"] as const;

export function interpretarOrden(j: unknown): Orden | null {
  if (typeof j !== "object" || j === null || Array.isArray(j)) return null;
  const o = j as Record<string, unknown>;
  const r: Orden = {};
  for (const k of CLAVES_TEXTO) if (typeof o[k] === "string") r[k] = o[k] as string;
  if (typeof o.zoom === "number") r.zoom = o.zoom;
  const destino = r.abrir ?? r.centrar ?? r.doc ?? r.enfocar ?? r.ficha ?? r.embed;
  return destino === undefined ? null : r;
}

export const acotarZoomOrden = (z: number) => Math.min(8, Math.max(0.02, z));

export interface PuertasOrden {
  actual(): string | null;
  ponerCentrarPendiente(id: string | undefined): void;
  abrir(id: string): Promise<boolean>;
  centrar(id: string): boolean;
  doc(ruta: string): void;
  enfocar(id: string): boolean;
  vistaTareas(v: string): void;
  zoom(z: number): void;
  ficha(id: string): void;
  embed(id: string): void;
}

export async function aplicarOrden(o: Orden, p: PuertasOrden): Promise<void> {
  if (o.abrir !== undefined && o.abrir !== p.actual()) {
    p.ponerCentrarPendiente(o.centrar);
    await p.abrir(o.abrir);
  } else if (o.centrar !== undefined) {
    p.centrar(o.centrar);
  }
  if (o.doc !== undefined) p.doc(o.doc);
  if (o.enfocar !== undefined) p.enfocar(o.enfocar);
  if (o.tareasVista !== undefined) p.vistaTareas(o.tareasVista);
  if (o.zoom !== undefined && Number.isFinite(o.zoom) && o.zoom > 0) p.zoom(acotarZoomOrden(o.zoom));
  if (o.ficha !== undefined) p.ficha(o.ficha);
  if (o.embed !== undefined) p.embed(o.embed);
}
