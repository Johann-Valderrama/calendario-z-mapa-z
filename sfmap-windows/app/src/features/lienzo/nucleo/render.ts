import { el, type Elemento } from "../../modelo";
import type { Camara } from "./camara";
import { caja, cajaConGiro, cajaDePuntos, centro, inflar, intersecta, type Rect } from "./geometria";
import { cajaVisual } from "./hittest";
import type { CacheImagenes } from "./imagenes";
import type { Lienzo } from "./lienzo";
import {
  fondoActual, listarFiltros, listarSuperposiciones, pintorDe,
  type CapaElemento, type InfoPintado, type Pintor,
} from "./registro";


export const HOLGURA_VISTA = 320;

export interface Escena {
  elementos: readonly Elemento[];
  camara: Camara;
  dpr: number;
  tema: unknown;
  detalle: boolean;
  exportando: boolean;
  editandoId: string | null;
  imagenes: CacheImagenes;
  porId(id: string): Elemento | undefined;
  redibujar(): void;
  lienzo: Lienzo | null;
  colorFondo?: string;
  omitir?: string;
}

export interface EstadisticasCuadro {
  pintados: number;
  porTipo: Record<string, number>;
  recortados: number;
  sinPintor: number;
  errores: number;
  ms: number;
}

export function tocaVista(e: Elemento, p: Pintor | undefined, vista: Rect): boolean {
  if (p?.cajaRecorte) {
    const r = p.cajaRecorte(e);
    return r === null || r.width <= 0 || r.height <= 0 || intersecta(r, vista);
  }
  if (el.tipo(e) === "connector") {
    const r = cajaDePuntos(e.points);
    return r === null || intersecta(inflar(r, 80), vista);
  }
  const r = cajaVisual(e);
  if (r.width <= 0 || r.height <= 0) return true;
  return intersecta(inflar(cajaConGiro(e, r), 40), vista);
}

const capaDe = (p: Pintor) => p.capa ?? "contenido";
const ORDEN_CAPAS: CapaElemento[] = ["seccion", "conector", "contenido"];
let avisados = 0;

export function dibujarEscena(ctx: CanvasRenderingContext2D, esc: Escena): EstadisticasCuadro {
  const t0 = performance.now();
  const cam = esc.camara;
  const st: EstadisticasCuadro = { pintados: 0, porTipo: {}, recortados: 0, sinPintor: 0, errores: 0, ms: 0 };

  const vista = cam.rectMundo(HOLGURA_VISTA);
  const visibles: { e: Elemento; p: Pintor }[] = [];
  const ordenados = esc.elementos.map((e, i) => ({ e, i, z: el.z(e) })).sort((a, b) => a.z - b.z || a.i - b.i);
  for (const { e } of ordenados) {
    const p = pintorDe(el.tipo(e));
    if (!p) { st.sinPintor++; continue; }
    if (!tocaVista(e, p, vista)) { st.recortados++; continue; }
    visibles.push({ e, p });
  }

  let obst: Rect[] | null = null;
  const info = infoDe(esc, t0, () => (obst ??= visibles
    .filter(({ e }) => el.tipo(e) !== "connector" && el.tipo(e) !== "frame" && el.rol(e) !== "drawn")
    .map(({ e }) => cajaVisual(e))));

  ctx.setTransform(esc.dpr, 0, 0, esc.dpr, 0, 0);
  ctx.globalAlpha = 1;
  const f = fondoActual();
  if (f) protegido(ctx, () => f(ctx, info), st);
  else { ctx.fillStyle = esc.colorFondo ?? "#ffffff"; ctx.fillRect(0, 0, cam.ancho, cam.alto); }

  aMundo(ctx, esc);

  const filtros = listarFiltros();
  for (const capa of ORDEN_CAPAS) {
    for (const { e, p } of visibles) {
      const propia = capaDe(p) === capa;
      const pintar = propia ? p.pintar : capa === "contenido" ? p.pintarEnContenido : undefined;
      if (!pintar) continue;
      const editando = el.id(e) === esc.editandoId;
      if (editando && el.tipo(e) === "text") continue;
      let alfa = 1, capaAlfa = 1, escala = 1, ocultar = false, dx = 0, dy = 0;
      const recortes: Rect[] = [];
      info.capa = capa;
      for (const fl of filtros) {
        const a = fl(e, info);
        if (!a) continue;
        if (a.ocultar) ocultar = true;
        if (a.alfa !== undefined) alfa *= a.alfa;
        if (a.capa !== undefined) capaAlfa *= a.capa;
        if (a.escala !== undefined) escala *= a.escala;
        if (a.desplazar) { dx += a.desplazar.x; dy += a.desplazar.y; }
        if (a.recorte) recortes.push(a.recorte);
      }
      if (ocultar) continue;
      info.editando = editando;
      ctx.save();
      for (const r of recortes) { ctx.beginPath(); ctx.rect(r.x, r.y, r.width, r.height); ctx.clip(); }
      if (dx !== 0 || dy !== 0) ctx.translate(dx, dy);
      const c = centro(caja(e));
      if (escala !== 1) { ctx.translate(c.x, c.y); ctx.scale(escala, escala); ctx.translate(-c.x, -c.y); }
      if ((p.girar ?? true) && Math.abs(el.giro(e)) > 1e-4) {
        ctx.translate(c.x, c.y); ctx.rotate(el.giro(e)); ctx.translate(-c.x, -c.y);
      }
      const fundido = Math.max(0, Math.min(1, capaAlfa));
      const hoja = fundido < 1 ? hojaPara(ctx) : null;
      const destino = hoja ?? ctx;
      if (hoja) { hoja.save(); hoja.setTransform(ctx.getTransform()); }
      destino.globalAlpha = Math.max(0, Math.min(1, el.opacidad(e) * alfa * (hoja ? 1 : fundido)));
      if (protegido(destino, () => pintar.call(p, destino, e, info), st) && propia) {
        st.pintados++;
        st.porTipo[el.tipo(e)] = (st.porTipo[el.tipo(e)] ?? 0) + 1;
      }
      if (hoja) {
        hoja.restore();
        ctx.setTransform(1, 0, 0, 1, 0, 0);
        ctx.globalAlpha = fundido;
        ctx.drawImage(hoja.canvas, 0, 0);
      }
      ctx.restore();
    }
  }
  info.editando = false;
  for (const { e, p } of visibles) {
    if (!p.pintarEncima) continue;
    ctx.save();
    ctx.globalAlpha = el.opacidad(e);
    protegido(ctx, () => p.pintarEncima!(ctx, e, info), st);
    ctx.restore();
  }

  if (esc.lienzo) {
    const sups = listarSuperposiciones();
    for (const s of sups) if (s.espacio === "mundo" && s.id !== esc.omitir) { ctx.save(); protegido(ctx, () => s.pintar(ctx, info, esc.lienzo!), st); ctx.restore(); }
    ctx.setTransform(esc.dpr, 0, 0, esc.dpr, 0, 0);
    for (const s of sups) if (s.espacio === "pantalla" && s.id !== esc.omitir) { ctx.save(); protegido(ctx, () => s.pintar(ctx, info, esc.lienzo!), st); ctx.restore(); }
  }
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  st.ms = performance.now() - t0;
  return st;
}

export function dibujarSuperposicion(ctx: CanvasRenderingContext2D, esc: Escena, id: string): void {
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.clearRect(0, 0, ctx.canvas.width, ctx.canvas.height);
  const s = esc.lienzo ? listarSuperposiciones().find((x) => x.id === id) : undefined;
  if (!s) return;
  const st: EstadisticasCuadro = { pintados: 0, porTipo: {}, recortados: 0, sinPintor: 0, errores: 0, ms: 0 };
  if (s.espacio === "mundo") aMundo(ctx, esc);
  else ctx.setTransform(esc.dpr, 0, 0, esc.dpr, 0, 0);
  ctx.save();
  protegido(ctx, () => s.pintar(ctx, infoDe(esc, performance.now(), () => []), esc.lienzo!), st);
  ctx.restore();
  ctx.setTransform(1, 0, 0, 1, 0, 0);
}

function infoDe(esc: Escena, ahora: number, obstaculos: () => readonly Rect[]): InfoPintado {
  const cam = esc.camara;
  return {
    camara: { ...cam.estado, ancho: cam.ancho, alto: cam.alto },
    zoom: cam.zoom,
    detalle: esc.detalle,
    exportando: esc.exportando,
    tema: esc.tema,
    editando: false,
    imagenes: esc.imagenes,
    porId: esc.porId,
    redibujar: esc.redibujar,
    ahora,
    obstaculos,
  };
}

function aMundo(ctx: CanvasRenderingContext2D, esc: Escena): void {
  const cam = esc.camara;
  ctx.setTransform(esc.dpr, 0, 0, esc.dpr, 0, 0);
  ctx.translate(cam.ancho / 2, cam.alto / 2);
  ctx.scale(cam.zoom, cam.zoom);
  ctx.translate(-cam.x, -cam.y);
}

let hojaCompartida: CanvasRenderingContext2D | null = null;

function hojaPara(ctx: CanvasRenderingContext2D): CanvasRenderingContext2D | null {
  const lienzo = ctx.canvas as HTMLCanvasElement | undefined;
  if (!lienzo || typeof document === "undefined" || !(lienzo.width > 0 && lienzo.height > 0)) return null;
  hojaCompartida ??= document.createElement("canvas").getContext("2d");
  const h = hojaCompartida;
  if (!h) return null;
  if (h.canvas.width !== lienzo.width || h.canvas.height !== lienzo.height) {
    h.canvas.width = lienzo.width;
    h.canvas.height = lienzo.height;
  } else {
    h.setTransform(1, 0, 0, 1, 0, 0);
    h.clearRect(0, 0, h.canvas.width, h.canvas.height);
  }
  return h;
}

function protegido(ctx: CanvasRenderingContext2D, f: () => void, st: EstadisticasCuadro): boolean {
  try {
    f();
    return true;
  } catch (err) {
    st.errores++;
    if (avisados++ < 20) console.error("[lienzo] un pintor fallo; el cuadro sigue", err);
    ctx.globalAlpha = 1;
    return false;
  }
}
