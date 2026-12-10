import type { MedidorBarra } from "../barra-contextual";
import { el, type Elemento, type Json } from "../modelo";
import { aplicarEstilo, estiloLeido, familiaDe, revisarEstilo, type CampoEstilo, type Estilo } from "./estilo";

export interface Cambio { id: string; x?: number; y?: number; width?: number; height?: number; texto?: string; estilo?: Estilo }

export interface Escritor {
  escribir(e: Elemento, texto: string): Elemento;
  remaquetar(e: Elemento): Elemento;
  textoDe(e: Elemento): string;
  admiteTexto(e: Elemento): boolean;
  medidorEstilo: MedidorBarra;
}

export type Campo = "x" | "y" | "width" | "height" | "texto" | "estilo";
const CAMPOS: Campo[] = ["x", "y", "width", "height", "texto"];

export interface Plan { id: string; campos: Campo[]; antes: Record<string, Json>; original: Elemento; nuevo: Elemento }

export function rechazoDe(e: Elemento, c: Cambio, w: Escritor, i = 0): { campo: string; esperado?: string } | null {
  if (el.bloqueado(e)) return { campo: "id" };
  const pedidos = CAMPOS.filter((k) => c[k] !== undefined);
  if (el.tipo(e) === "connector" && pedidos.length) return { campo: pedidos[0] };
  if (c.texto !== undefined && !w.admiteTexto(e)) return { campo: "texto" };
  if (c.estilo !== undefined) {
    const r = revisarEstilo(c.estilo, el.tipo(e), `cambios[${i}].estilo`, familiaDe(e));
    if (r) return r;
  }
  return null;
}

const actual = (e: Elemento, k: Exclude<Campo, "estilo">, w: Escritor): number | string => {
  switch (k) {
    case "x": return el.x(e);
    case "y": return el.y(e);
    case "width": return el.ancho(e);
    case "height": return el.alto(e);
    case "texto": return w.textoDe(e);
  }
};

const sinSello = (e: Elemento) => JSON.stringify({ ...e, updatedAt: 0 });

export function planear(e: Elemento, c: Cambio, w: Escritor): Plan {
  const campos: Campo[] = CAMPOS.filter((k) => c[k] !== undefined && c[k] !== actual(e, k as Exclude<Campo, "estilo">, w));
  const antes: Record<string, Json> = {};
  for (const k of campos) antes[k] = actual(e, k as Exclude<Campo, "estilo">, w);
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
  if (c.estilo !== undefined) {
    const previo = nuevo;
    const conEstilo = aplicarEstilo(nuevo, c.estilo, w.medidorEstilo);
    if (sinSello(conEstilo) !== sinSello(previo)) {
      nuevo = conEstilo;
      campos.push("estilo");
      antes.estilo = estiloLeido(e, Object.keys(c.estilo) as CampoEstilo[]);
    }
  }
  return { id: el.id(e), campos, antes, original: e, nuevo };
}

export const resueltoDeCambio = (p: Plan) => ({
  id: p.id, tipo: el.tipo(p.nuevo), x: el.x(p.nuevo), y: el.y(p.nuevo), width: el.ancho(p.nuevo), height: el.alto(p.nuevo),
  cambiado: p.campos, antes: p.antes,
});
