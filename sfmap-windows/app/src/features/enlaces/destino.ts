import { el, type Elemento } from "../modelo";

export type Destino =
  | { tipo: "documento"; ruta: string }
  | { tipo: "pagina"; id: string }
  | { tipo: "elemento"; id: string }
  | { tipo: "video" | "web"; url: string }
  | { tipo: "app"; nombre: string; vista: string | null };

export function esVideo(s: string): boolean {
  const b = s.toLowerCase();
  if (b.endsWith(".mp4") || b.endsWith(".mov") || b.endsWith(".webm")) return true;
  return ["youtube.com/watch", "youtu.be/", "youtube.com/embed", "sfcast", "/cast/", "vimeo.com/"].some((a) => b.includes(a));
}

const empieza = (s: string, p: string) => s.toLowerCase().startsWith(p);

export function leerEnlace(liga: string | null | undefined): Destino | null {
  let s = (liga ?? "").trim();
  if (s === "") return null;
  if (empieza(s, "doc:")) {
    const ruta = s.slice(4).replace(/^\/+/, "");
    return ruta === "" || ruta.split("/").includes("..") ? null : { tipo: "documento", ruta };
  }
  if (empieza(s, "app:")) {
    let n = s.slice(4).trim();
    let vista: string | null = null;
    const q = n.indexOf("?");
    if (q >= 0) {
      const cola = n.slice(q + 1);
      n = n.slice(0, q);
      if (cola.startsWith("vista=")) vista = cola.slice(6);
    }
    n = n.toLowerCase();
    return n === "" ? null : { tipo: "app", nombre: n, vista };
  }
  if (empieza(s, "page:")) {
    const id = s.slice(5).trim();
    return id === "" ? null : { tipo: "pagina", id };
  }
  if (empieza(s, "node:")) {
    const id = s.slice(5).trim();
    return id === "" || /\s/.test(id) ? null : { tipo: "elemento", id };
  }
  if (empieza(s, "video:")) s = s.slice(6);
  if (!s.includes("://")) s = `https://${s}`;
  let url: string;
  try { url = new URL(s).href; } catch { return null; }
  return { tipo: esVideo(s) ? "video" : "web", url };
}

export function permiteEnlace(liga: string | undefined | null, documentosActivos = false): boolean {
  if (typeof liga !== "string" || liga.trim() === "") return false;
  return leerEnlace(liga)?.tipo !== "documento" || documentosActivos;
}

export const ligaDe = (e: Elemento): string | undefined => (typeof e.link === "string" ? e.link : undefined);


export const radioMarca = (zoom: number): number => 7 / zoom;

export function centroMarca(e: Elemento, zoom: number): { x: number; y: number } {
  const r = radioMarca(zoom);
  return { x: el.x(e) + el.ancho(e) - r - 6 / zoom, y: el.y(e) + r + 6 / zoom };
}

export function enMarca(e: Elemento, p: { x: number; y: number }, zoom: number): boolean {
  const c = centroMarca(e, zoom);
  return Math.hypot(p.x - c.x, p.y - c.y) <= radioMarca(zoom) + 2 / zoom;
}
