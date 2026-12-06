import type { Elemento } from "../../modelo";
import type { EstadoCamara } from "./camara";
import type { EventoPuntero, EventoRueda, EventoTecla } from "./entrada";
import type { Punto, Rect } from "./geometria";
import type { CacheImagenes } from "./imagenes";
import type { Lienzo } from "./lienzo";



export type CapaElemento = "seccion" | "conector" | "contenido";

export interface InfoPintado {
  camara: Readonly<EstadoCamara> & { ancho: number; alto: number };
  zoom: number;
  detalle: boolean;
  exportando: boolean;
  tema: unknown;
  editando: boolean;
  capa?: CapaElemento;
  imagenes: CacheImagenes;
  porId(id: string): Elemento | undefined;
  redibujar(): void;
  ahora: number;
  obstaculos(): readonly Rect[];
}

export interface Pintor {
  capa?: CapaElemento;
  girar?: boolean;
  pintar(ctx: CanvasRenderingContext2D, e: Elemento, info: InfoPintado): void;
  pintarEncima?(ctx: CanvasRenderingContext2D, e: Elemento, info: InfoPintado): void;
  pintarEnContenido?(ctx: CanvasRenderingContext2D, e: Elemento, info: InfoPintado): void;
  cajaVisual?(e: Elemento): Rect;
  cajaRecorte?(e: Elemento): Rect | null;
  contiene?(e: Elemento, p: Punto, tol: number): boolean;
}

export interface AjustePintado { ocultar?: boolean; alfa?: number; capa?: number; escala?: number; desplazar?: Punto; recorte?: Rect }
export type FiltroPintado = (e: Elemento, info: InfoPintado) => AjustePintado | null | undefined;

export type PintorFondo = (ctx: CanvasRenderingContext2D, info: InfoPintado) => void;

export interface Superposicion {
  id: string;
  orden: number;
  espacio: "mundo" | "pantalla";
  pintar(ctx: CanvasRenderingContext2D, info: InfoPintado, l: Lienzo): void;
}


export interface Captura {
  mover?(ev: EventoPuntero, l: Lienzo): void;
  soltar?(ev: EventoPuntero, l: Lienzo): void;
  cancelar?(l: Lienzo): void;
  cursor?: string;
  vivo?: string;
}

export interface Herramienta {
  id: string;
  nombre: string;
  tecla?: string;
  grupo?: string;
  orden?: number;
  cursor?: string;
  conservaSeleccion?: boolean;
  activar?(l: Lienzo): void;
  desactivar?(l: Lienzo): void;
  pulsar?(ev: EventoPuntero, l: Lienzo): Captura | null | undefined;
  sobrevolar?(ev: EventoPuntero, l: Lienzo): string | null | undefined;
}

export interface Gesto {
  id: string;
  prioridad: number;
  pulsar?(ev: EventoPuntero, l: Lienzo): Captura | null | undefined;
  sobrevolar?(ev: EventoPuntero, l: Lienzo): string | null | undefined;
  rueda?(ev: EventoRueda, l: Lienzo): boolean | void;
  salir?(l: Lienzo): void;
}

export interface Atajo {
  id: string;
  combo: string | string[];
  prioridad?: number;
  enCampos?: boolean;
  repetir?: boolean;
  cuando?(l: Lienzo): boolean;
  accion(ev: EventoTecla, l: Lienzo): boolean | void;
  alSoltar?(ev: EventoTecla, l: Lienzo): void;
}

export interface DeshacerDeFoco {
  activo(): boolean;
  deshacer(): void;
  rehacer(): void;
}


type Oyente = () => void;
const oyentes = new Set<Oyente>();
const avisar = () => { for (const f of oyentes) f(); };

const pintores = new Map<string, Pintor>();
const herramientas = new Map<string, Herramienta>();
const gestos = new Map<string, Gesto>();
const atajos = new Map<string, Atajo>();
const superposiciones = new Map<string, Superposicion>();
const filtros: FiltroPintado[] = [];
const fondos: PintorFondo[] = [];

function quitarSi<T>(m: Map<string, T>, k: string, v: T) {
  return () => { if (m.get(k) === v) { m.delete(k); avisar(); } };
}

export function registrarPintor(tipo: string, p: Pintor): () => void {
  pintores.set(tipo, p); avisar();
  return quitarSi(pintores, tipo, p);
}
export const pintorDe = (tipo: string): Pintor | undefined => pintores.get(tipo) ?? pintores.get("*");

export function registrarHerramienta(h: Herramienta): () => void {
  herramientas.set(h.id, h); avisar();
  return quitarSi(herramientas, h.id, h);
}
export const herramientaDe = (id: string) => herramientas.get(id);
export const listarHerramientas = (): Herramienta[] =>
  [...herramientas.values()].sort((a, b) => (a.orden ?? 0) - (b.orden ?? 0));

export function registrarGesto(g: Gesto): () => void {
  gestos.set(g.id, g); avisar();
  return quitarSi(gestos, g.id, g);
}
export const listarGestos = (): Gesto[] => [...gestos.values()].sort((a, b) => b.prioridad - a.prioridad);

export function registrarAtajo(a: Atajo): () => void {
  atajos.set(a.id, a); avisar();
  return quitarSi(atajos, a.id, a);
}
export const listarAtajos = (): Atajo[] => [...atajos.values()].sort((a, b) => (b.prioridad ?? 0) - (a.prioridad ?? 0));

export function registrarSuperposicion(s: Superposicion): () => void {
  superposiciones.set(s.id, s); avisar();
  return quitarSi(superposiciones, s.id, s);
}
export const listarSuperposiciones = (): Superposicion[] => [...superposiciones.values()].sort((a, b) => a.orden - b.orden);

export function registrarFiltroPintado(f: FiltroPintado): () => void {
  filtros.push(f); avisar();
  return () => { const i = filtros.indexOf(f); if (i >= 0) { filtros.splice(i, 1); avisar(); } };
}
export const listarFiltros = (): readonly FiltroPintado[] => filtros;

export function registrarFondo(f: PintorFondo): () => void {
  fondos.push(f); avisar();
  return () => { const i = fondos.lastIndexOf(f); if (i >= 0) { fondos.splice(i, 1); avisar(); } };
}
export const fondoActual = (): PintorFondo | null => fondos[fondos.length - 1] ?? null;

export function alCambiarRegistro(f: Oyente): () => void {
  oyentes.add(f);
  return () => oyentes.delete(f);
}
