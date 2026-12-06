import { el, type Elemento } from "../modelo";
import { cajaVisual, puntosDe, unionDe, type Punto, type Rect } from "../lienzo";


export const MANIJAS = ["nw", "n", "ne", "e", "se", "s", "sw", "w"] as const;
export type Manija = (typeof MANIJAS)[number];
export const GIRO = "rotate";

export const MANIJA_PX = 9;
export const MANIJA_TEXTO_PX = 6;
export const GIRO_SEPARACION_PX = 26;
export const GIRO_AGARRE_PX = 13;
export const GIRO_ESQUINA_PX = 20;
export const PUERTO_AIRE_PX = 13;
export const PUERTO_R_PX = 6.5;
export const PUERTO_AGARRE_PX = 13;
export const EXTREMO_R_PX = 6;
export const EXTREMO_AGARRE_PX = 12;
export const CODO_R_PX = 4.5;

export function centroManija(r: Rect, h: string): Punto {
  const mx = r.x + r.width / 2, my = r.y + r.height / 2, x1 = r.x + r.width, y1 = r.y + r.height;
  switch (h) {
    case "nw": return { x: r.x, y: r.y };
    case "n": return { x: mx, y: r.y };
    case "ne": return { x: x1, y: r.y };
    case "e": return { x: x1, y: my };
    case "se": return { x: x1, y: y1 };
    case "s": return { x: mx, y: y1 };
    case "sw": return { x: r.x, y: y1 };
    default: return { x: r.x, y: my };
  }
}

export const centroGiro = (r: Rect, zoom: number): Punto => ({ x: r.x + r.width / 2, y: r.y - GIRO_SEPARACION_PX / zoom });

export function giroEnEsquina(r: Rect, p: Punto, zoom: number): "nw" | "ne" | "se" | "sw" | null {
  const fuera = GIRO_ESQUINA_PX / zoom;
  const dentro = (MANIJA_PX / 2 + 3) / zoom;
  for (const h of ["nw", "ne", "se", "sw"] as const) {
    const c = centroManija(r, h);
    const dx = p.x - c.x, dy = p.y - c.y;
    if (Math.abs(dx) > fuera || Math.abs(dy) > fuera) continue;
    const haciaFuera = (h === "nw" && dx <= dentro && dy <= dentro)
      || (h === "ne" && dx >= -dentro && dy <= dentro)
      || (h === "se" && dx >= -dentro && dy >= -dentro)
      || (h === "sw" && dx <= dentro && dy >= -dentro);
    if (!haciaFuera) continue;
    if (Math.abs(dx) <= dentro && Math.abs(dy) <= dentro) continue;
    return h;
  }
  return null;
}

export function manijaEn(r: Rect, p: Punto, zoom: number, texto = false): Manija | typeof GIRO | null {
  const g = centroGiro(r, zoom);
  if (!texto && Math.hypot(p.x - g.x, p.y - g.y) <= GIRO_AGARRE_PX / zoom) return GIRO;
  const radio = (MANIJA_PX / 2 + 3) / zoom;
  for (const h of MANIJAS) {
    if (texto && (h === "n" || h === "s")) continue;
    const c = centroManija(r, h);
    if (Math.abs(p.x - c.x) <= radio && Math.abs(p.y - c.y) <= radio) return h;
  }
  return giroEnEsquina(r, p, zoom) !== null ? GIRO : null;
}


export const PUERTOS = ["n", "e", "s", "w"] as const;
export type Puerto = (typeof PUERTOS)[number];

const cajaDe = (e: Elemento): Rect => ({ x: el.x(e), y: el.y(e), width: el.ancho(e), height: el.alto(e) });

export function puertosDe(e: Elemento, zoom: number): { id: Puerto; p: Punto }[] {
  const b = cajaDe(e), g = PUERTO_AIRE_PX / zoom;
  return [
    { id: "n", p: { x: b.x + b.width / 2, y: b.y - g } },
    { id: "e", p: { x: b.x + b.width + g, y: b.y + b.height / 2 } },
    { id: "s", p: { x: b.x + b.width / 2, y: b.y + b.height + g } },
    { id: "w", p: { x: b.x - g, y: b.y + b.height / 2 } },
  ];
}

export function puertoEn(e: Elemento, p: Punto, zoom: number): Puerto | null {
  const r = PUERTO_AGARRE_PX / zoom;
  for (const q of puertosDe(e, zoom)) if (Math.hypot(p.x - q.p.x, p.y - q.p.y) <= r) return q.id;
  return null;
}

export const aceptaPuertos = (e: Elemento): boolean =>
  ["shape", "frame", "image", "table", "code", "text", "embed"].includes(el.tipo(e));

export function cercaDe(e: Elemento, p: Punto, zoom: number): boolean {
  const m = (PUERTO_AIRE_PX + PUERTO_R_PX * 2) / zoom, b = cajaDe(e);
  return p.x >= b.x - m && p.x <= b.x + b.width + m && p.y >= b.y - m && p.y <= b.y + b.height + m;
}


export type Extremo = "desde" | "hasta";

export function extremosDe(conn: Elemento): { cual: Extremo; p: Punto }[] {
  const r = puntosDe(conn.points);
  if (r.length < 2) return [];
  return [{ cual: "desde", p: r[0] }, { cual: "hasta", p: r[r.length - 1] }];
}

export function extremoEn(conn: Elemento, p: Punto, zoom: number): Extremo | null {
  const radio = EXTREMO_AGARRE_PX / zoom;
  for (const q of extremosDe(conn)) if (Math.hypot(p.x - q.p.x, p.y - q.p.y) <= radio) return q.cual;
  return null;
}

export const codosDe = (conn: Elemento): Punto[] => puntosDe(conn.waypoints);


export const cajaDeSeleccion = (els: readonly Elemento[]): Rect | null => unionDe(els.map((e) => cajaVisual(e)));

export function cajaDeManijas(sel: readonly Elemento[]): Rect | null {
  const s = sel.filter((e) => el.tipo(e) !== "connector");
  if (s.length === 0 || !s.some((e) => !el.bloqueado(e))) return null;
  return unionDe(s.map((e) => cajaVisual(e)));
}

export const seleccionSoloTexto = (sel: readonly Elemento[]): boolean =>
  sel.length > 0 && sel.every((e) => el.tipo(e) === "text");
