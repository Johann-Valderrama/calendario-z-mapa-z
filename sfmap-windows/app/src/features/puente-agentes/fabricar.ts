import { remaquetar, type MedidorBarra } from "../barra-contextual";
import { crear, el, type Elemento, type EstiloTexto, type Medidor } from "../modelo";
import { aplicarEstilo, colorDe, type Estilo } from "./estilo";
import { analizarImagen, esFallo, type Natural, type PedidoImagen } from "./imagen";

export interface Punto { x: number; y: number }

export type Pedido = (
  | { tipo: "nota"; ref?: string; centro: Punto; texto?: string }
  | { tipo: "texto"; ref?: string; centro: Punto; texto: string; ancho?: number }
  | { tipo: "figura"; ref?: string; centro: Punto; forma: string; texto?: string; ancho?: number; alto?: number }
  | { tipo: "seccion"; ref?: string; centro: Punto; titulo?: string; ancho?: number; alto?: number }
  | { tipo: "tabla"; ref?: string; centro: Punto; celdas: string[][] }
  | { tipo: "codigo"; ref?: string; centro: Punto; codigo: string; lenguaje?: string }
  | { tipo: "conector"; ref?: string; desde: string; hasta: string }
  | ({ tipo: "imagen"; ref?: string; centro: Punto; ancho?: number; alt?: string } & PedidoImagen)
  | { tipo: "tinta"; ref?: string; puntos: [number, number][]; grosor?: number; color?: string; marcador?: boolean }
) & { estilo?: Estilo };

export interface ImagenLista { src: string; natural: Natural }

const PREFIJOS: Record<string, string> = { nota: "sticky", texto: "text", seccion: "section", tabla: "table", codigo: "code", conector: "conn", imagen: "img", tinta: "ink" };
const TIPO_DOC: Record<string, string> = { nota: "shape", figura: "shape", texto: "text", seccion: "frame", tabla: "table", codigo: "code", conector: "connector", imagen: "image", tinta: "ink" };
const GROSOR_TINTA = 4;

export const tipoDocDe = (p: { tipo: string }) => TIPO_DOC[p.tipo] ?? p.tipo;
export const familiaInicialDe = (p: { tipo: string }) => (p.tipo === "codigo" ? "jetbrains-mono" : "montserrat");

const base36 = (n: number) => n.toString(36);

export function parteDeClave(semilla: string): string {
  const n = parseInt(semilla.slice(0, 10) || "0", 16);
  return (Number.isFinite(n) ? n : 0).toString(36).padStart(8, "0");
}

export const prefijoDe = (p: Pedido) => (p.tipo === "figura" ? p.forma : PREFIJOS[p.tipo]);

export const idsDerivados = (semilla: string, pedidos: readonly Pedido[]): string[] => {
  const a = parteDeClave(semilla);
  return pedidos.map((p, i) => `${prefijoDe(p)}-${a}-${base36(i)}`);
};

export interface Resuelto { ref: string | null; id: string; tipo: string; x: number; y: number; width: number; height: number }

export const resueltoDe = (e: Elemento, ref: string | undefined): Resuelto => ({
  ref: ref ?? null, id: el.id(e), tipo: el.tipo(e), x: el.x(e), y: el.y(e), width: el.ancho(e), height: el.alto(e),
});

function centrar(e: Elemento, c: Punto): Elemento {
  return { ...e, x: c.x - el.ancho(e) / 2, y: c.y - el.alto(e) / 2 };
}

/** Sin imagen lista (un ensayo o un SVG aún sin dibujar) sale con `src` vacío pero con su caja real. */
function imagenDe(p: Extract<Pedido, { tipo: "imagen" }>, lista: ImagenLista | undefined, z: number, op: { ahora: number }): Elemento {
  const a = analizarImagen(p, "");
  const natural = lista?.natural ?? (esFallo(a) ? { width: 1, height: 1 } : a.natural);
  const src = lista?.src ?? (!esFallo(a) && a.tipo === "datos" ? a.src : "");
  let e = crear.imagen(p.centro, src, natural, z, p.alt, op);
  if (p.ancho !== undefined) {
    const w = Math.round(p.ancho), h = Math.max(1, Math.round((p.ancho * natural.height) / natural.width));
    e = { ...e, x: p.centro.x - w / 2, y: p.centro.y - h / 2, width: w, height: h };
  }
  return e;
}

const CAMBIAN_LETRA =["tamano", "peso", "negrita", "cursiva", "subrayado", "tachado", "familia"];

/** Un texto sin `ancho` nace ajustado a su letra: se vuelve a medir con la columna de 520, como si la mano lo escribiera ya con ese estilo. */
function ajustarTexto(e: Elemento, m: MedidorBarra): Elemento {
  const s = e.style as unknown as EstiloTexto;
  const r = m.cortar(el.textoLibre(e) ?? "", s, 520);
  return remaquetar(el.tocar(e, { width: Math.max(40, Math.ceil(r.ancho)) }), m);
}

export function fabricar(pedidos: readonly Pedido[], ids: readonly string[], z0: number, medidor: Medidor,
  destino: (v: string) => string, ahora = Date.now(), medidorEstilo?: MedidorBarra, imagenes: readonly (ImagenLista | undefined)[] = []): Elemento[] {
  let z = z0;
  const op = { ahora };
  return pedidos.map((p, i) => {
    let e: Elemento;
    switch (p.tipo) {
      case "nota": e = crear.nota(p.centro, z++, p.texto ?? "", medidor, op); break;
      case "texto": e = crear.textoLibre(p.centro, z++, p.texto, medidor, p.ancho, op); break;
      case "figura": {
        const w = p.ancho ?? 180, h = p.alto ?? 120;
        e = crear.figura(p.forma, { x: p.centro.x - w / 2, y: p.centro.y - h / 2, width: w, height: h }, z++, p.texto ?? "", "drawn", medidor, op);
        break;
      }
      case "seccion": {
        const w = Math.max(160, p.ancho ?? 180), h = Math.max(120, p.alto ?? 120);
        e = crear.seccion({ x: p.centro.x - w / 2, y: p.centro.y - h / 2, width: w, height: h }, p.titulo ?? "Sección", op);
        break;
      }
      case "tabla": e = crear.tabla(p.centro, p.celdas, z++, medidor, op); break;
      case "codigo": e = crear.codigo(p.centro, p.codigo, z++, p.lenguaje ?? "ts", op); break;
      case "conector": e = crear.conector(destino(p.desde), destino(p.hasta), -1, undefined, undefined, op); break;
      case "imagen": e = imagenDe(p, imagenes[i], z++, op); break;
      case "tinta": {
        const pts = p.puntos.map(([x, y]) => ({ x, y, p: 0.5 }));
        const color = p.color === undefined ? undefined : colorDe(p.color, "trazo") ?? undefined;
        e = crear.tinta(pts, z++, p.grosor ?? GROSOR_TINTA, p.marcador ?? false, color, op)!;
        break;
      }
    }
    if (p.estilo && medidorEstilo) {
      e = aplicarEstilo(e, p.estilo, medidorEstilo);
      if (p.tipo === "texto" && p.ancho === undefined && Object.keys(p.estilo).some((k) => CAMBIAN_LETRA.includes(k))) e = ajustarTexto(e, medidorEstilo);
    }
    if (p.tipo === "texto") e = centrar(e, p.centro);
    return { ...e, id: ids[i], updatedAt: ahora };
  });
}
