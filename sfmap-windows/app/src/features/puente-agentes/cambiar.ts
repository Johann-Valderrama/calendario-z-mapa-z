import { el, type Elemento } from "../modelo";

export interface Cambio { id: string; x?: number; y?: number; width?: number; height?: number; texto?: string }

export interface Escritor {
  escribir(e: Elemento, texto: string): Elemento;
  remaquetar(e: Elemento): Elemento;
  textoDe(e: Elemento): string;
  admiteTexto(e: Elemento): boolean;
}

export type Campo = "x" | "y" | "width" | "height" | "texto";
const CAMPOS: Campo[] = ["x", "y", "width", "height", "texto"];

export interface Plan { id: string; campos: Campo[]; antes: Record<string, number | string>; original: Elemento; nuevo: Elemento }

export function rechazoDe(e: Elemento, c: Cambio, w: Escritor): { campo: string } | null {
  if (el.bloqueado(e)) return { campo: "id" };
  const pedidos = CAMPOS.filter((k) => c[k] !== undefined);
  if (el.tipo(e) === "connector") return pedidos.length ? { campo: pedidos[0] } : null;
  if (c.texto !== undefined && !w.admiteTexto(e)) return { campo: "texto" };
  return null;
}

const actual = (e: Elemento, k: Campo, w: Escritor): number | string => {
  switch (k) {
    case "x": return el.x(e);
    case "y": return el.y(e);
    case "width": return el.ancho(e);
    case "height": return el.alto(e);
    case "texto": return w.textoDe(e);
  }
};

export function planear(e: Elemento, c: Cambio, w: Escritor): Plan {
  const campos = CAMPOS.filter((k) => c[k] !== undefined && c[k] !== actual(e, k, w));
  const antes: Record<string, number | string> = {};
  for (const k of campos) antes[k] = actual(e, k, w);
  let nuevo = e;
  const mueve = campos.includes("x") || campos.includes("y");
  const talla = campos.includes("width") || campos.includes("height");
  if (talla) {
    nuevo = el.ponerCaja(nuevo, { x: c.x ?? el.x(e), y: c.y ?? el.y(e), width: c.width ?? el.ancho(e), height: c.height ?? el.alto(e) });
    nuevo = w.remaquetar(nuevo);
  } else if (mueve) {
    nuevo = el.tocar(nuevo, { x: c.x ?? el.x(e), y: c.y ?? el.y(e) });
  }
  if (campos.includes("texto")) nuevo = w.escribir(nuevo, c.texto as string);
  return { id: el.id(e), campos, antes, original: e, nuevo };
}

export const resueltoDeCambio = (p: Plan) => ({
  id: p.id, tipo: el.tipo(p.nuevo), x: el.x(p.nuevo), y: el.y(p.nuevo), width: el.ancho(p.nuevo), height: el.alto(p.nuevo),
  cambiado: p.campos, antes: p.antes,
});
