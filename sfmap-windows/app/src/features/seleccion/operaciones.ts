import { caja, distanciaASegmento, puntosDe, type Lienzo, type Punto } from "../lienzo";
import { crear, el, type Elemento } from "../modelo";
import { ladoIntencional, ladoMasCercano, obstaculoDe, rerutear, reruteaTodo, rutear } from "../ruteo-conector";
import { cajaEnDireccion, cajaFantasma, candidatoConexion, opuesto } from "./geometria";
import { pedirEdicion } from "./ganchos";


export const FLECHAS: Readonly<Record<string, string>> = { connector: "ortogonal", "connector-recta": "recta", "connector-curva": "curva" };
export const esFlecha = (herramienta: string): boolean => herramienta in FLECHAS;

const zMinimo = (els: readonly Elemento[]) => (els.length ? Math.min(...els.map(el.z)) : 0);

export function moverVolatil(l: Lienzo, ids: ReadonlySet<string>, dx: number, dy: number, rapido: boolean): Set<string> {
  const movidos = new Set<string>();
  l.volatil((els) => {
    const out = els.map((e) => {
      if (!ids.has(el.id(e)) || el.bloqueado(e)) return e;
      movidos.add(el.id(e));
      return el.mover(e, dx, dy);
    });
    return movidos.size ? rerutear(out, movidos, { rapido }) : out;
  });
  return movidos;
}

export function empujar(l: Lienzo, dx: number, dy: number): boolean {
  const sel = l.seleccion.conjunto;
  if (sel.size === 0) return false;
  return l.editar("mover", (els) =>
    reruteaTodo(els.map((e) => (sel.has(el.id(e)) && !el.bloqueado(e) ? el.mover(e, dx, dy) : e))));
}

export function duplicar(l: Lienzo, ids: Iterable<string>, desplazamiento: Punto = { x: 24, y: 24 }): string[] {
  const set = new Set(ids);
  const originales = l.elementos.filter((e) => set.has(el.id(e)));
  if (originales.length === 0) return [];
  const mapa = new Map<string, string>();
  const z = l.zSiguiente;
  for (const o of originales) mapa.set(el.id(o), crear.nuevoId(el.tipo(o)));
  const copias: Elemento[] = [];
  originales.forEach((o, i) => {
    let c = { ...o, id: mapa.get(el.id(o)) as string, zIndex: z + i } as Elemento;
    if (el.tipo(o) === "connector") {
      const d = el.desdeId(o), h = el.hastaId(o);
      const nd = d !== undefined ? mapa.get(d) : undefined, nh = h !== undefined ? mapa.get(h) : undefined;
      if (!nd || !nh) return;
      c = { ...c, fromId: nd, toId: nh } as Elemento;
    } else {
      c = el.mover(c, desplazamiento.x, desplazamiento.y);
    }
    copias.push(c);
  });
  l.editar("duplicar", (els) => reruteaTodo([...els, ...copias]));
  const nuevos = copias.map(el.id);
  l.seleccion.poner(nuevos);
  return nuevos;
}

export function insertarCodo(l: Lienzo, conn: Elemento, w: Punto): number {
  const codos = puntosDe(conn.waypoints);
  const agarre = 8 / l.camara.zoom;
  for (let i = 0; i < codos.length; i++) if (Math.hypot(codos[i].x - w.x, codos[i].y - w.y) <= agarre) return i;
  const pts = puntosDe(conn.points);
  let mejor = { d: Infinity, tramo: 0 };
  for (let i = 0; i < Math.max(0, pts.length - 1); i++) {
    const d = distanciaASegmento(w, pts[i], pts[i + 1]);
    if (d < mejor.d) mejor = { d, tramo: i };
  }
  const indice = codos.length === 0 ? 0 : Math.min(codos.length, Math.max(0, mejor.tramo));
  const nuevos = [...codos];
  nuevos.splice(indice, 0, { x: w.x, y: w.y });
  ponerCodos(l, el.id(conn), nuevos, false);
  return indice;
}

export function ponerCodos(l: Lienzo, id: string, codos: Punto[], volatil: boolean): void {
  const fn = (els: readonly Elemento[]): Elemento[] => {
    const k = els.findIndex((e) => el.id(e) === id);
    if (k < 0) return [...els];
    const out = [...els];
    out[k] = el.tocar(out[k], { waypoints: codos.map((p) => ({ x: p.x, y: p.y })) });
    out[k] = rutear(out[k], out);
    return out;
  };
  if (volatil) l.volatil(fn); else l.editar("doblar", fn);
}

export function reenganchar(l: Lienzo, id: string, cual: "desde" | "hasta", w: Punto): boolean {
  const conn = l.porId(id);
  if (!conn) return false;
  const fijo = (cual === "desde" ? el.hastaId(conn) : el.desdeId(conn)) ?? "";
  const destino = candidatoConexion(l.elementos, w, l.camara.zoom, fijo);
  if (!destino || el.id(destino) === fijo) return false;
  const lado = ladoMasCercano(obstaculoDe(destino), w);
  return l.editar("reenganchar", (els) => {
    const k = els.findIndex((e) => el.id(e) === id);
    if (k < 0) return [...els];
    const out = [...els];
    out[k] = el.tocar(out[k], cual === "desde"
      ? { fromId: el.id(destino), fromPort: lado, waypoints: undefined }
      : { toId: el.id(destino), toPort: lado, waypoints: undefined });
    return reruteaTodo(out);
  });
}

export interface PedidoConexion {
  desde: string;
  puerto: string | null;
  desdePunto: Punto;
  en: Punto;
  arrastre: boolean;
  routing?: string;
}

export function conectar(l: Lienzo, p: PedidoConexion): string | null {
  const origen = l.porId(p.desde);
  if (!origen) return null;
  const lado = p.puerto ?? ladoIntencional(obstaculoDe(origen), p.desdePunto);
  const zConn = zMinimo(l.elementos) - 1;
  const destino = candidatoConexion(l.elementos, p.en, l.camara.zoom, p.desde);
  l.ponerHerramienta("seleccionar");
  if (destino) {
    const ladoDestino = ladoMasCercano(obstaculoDe(destino), p.en);
    let c = crear.conector(p.desde, el.id(destino), zConn, lado ?? undefined, ladoDestino);
    if (p.routing !== undefined) c = { ...c, routing: p.routing } as Elemento;
    l.editar("conectar", (els) => reruteaTodo([...els, c]));
    l.seleccion.poner([el.id(c)]);
    return el.id(c);
  }
  const r = p.arrastre ? cajaFantasma(caja(origen), p.en) : cajaEnDireccion(caja(origen), lado);
  const esFigura = el.tipo(origen) === "shape";
  const nueva = crear.figura(esFigura ? el.figura(origen) : "rect", r, l.zSiguiente, "", esFigura ? el.rol(origen) : "drawn");
  const c = crear.conector(p.desde, el.id(nueva), zConn, lado ?? undefined, opuesto(lado));
  l.editar("encadenar", (els) => reruteaTodo([...els, nueva, c]));
  l.seleccion.poner([el.id(nueva)]);
  pedirEdicion(l, el.id(nueva));
  return el.id(c);
}
