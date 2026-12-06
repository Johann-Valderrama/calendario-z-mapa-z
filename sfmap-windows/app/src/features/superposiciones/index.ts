import { cajaVisual, registrarSuperposicion, type Lienzo, type Punto, type Rect } from "../lienzo";
import { el, type Elemento } from "../modelo";
import { temaDe } from "../tema";
import {
  aceptaPuertos, cajaDeManijas, cajaDeSeleccion, codosDe, giroEnEsquina, seleccionSoloTexto,
} from "./geometria";
import {
  pintarCodos, pintarConexion, pintarExtremos, pintarFantasma, pintarFlechaGiro, pintarGuias, pintarManijas,
  pintarMarquesina, pintarObjetivo, pintarPuertos, pintarSeleccion, pintarVeloRecorte, type Guia,
} from "./pintores";

export {
  MANIJAS, GIRO, MANIJA_PX, GIRO_ESQUINA_PX, PUERTO_AIRE_PX, PUERTO_R_PX, EXTREMO_R_PX, CODO_R_PX,
  centroManija, centroGiro, giroEnEsquina, manijaEn, puertosDe, puertoEn, aceptaPuertos, cercaDe, extremosDe, extremoEn,
  codosDe, cajaDeSeleccion, cajaDeManijas, seleccionSoloTexto, type Manija, type Puerto, type Extremo,
} from "./geometria";
export { pintarSelloEnlace, type Guia } from "./pintores";


interface Estado {
  guias: readonly Guia[];
  marquesina: Rect | null;
  fantasma: { figura: string; rect: Rect; punteado: boolean } | null;
  conexion: { desde: Punto; hasta: Punto; sobre: boolean } | null;
  objetivo: string | null;
  puertos: { id: string; activo: string | null } | null;
  extremo: { conector: string; cual: string } | null;
  velo: Rect | null;
}

const estados = new WeakMap<Lienzo, Estado>();
const vacio = (): Estado => ({
  guias: [], marquesina: null, fantasma: null, conexion: null, objetivo: null, puertos: null, extremo: null, velo: null,
});
const estadoDe = (l: Lienzo): Estado => {
  let s = estados.get(l);
  if (!s) estados.set(l, (s = vacio()));
  return s;
};
function poner<K extends keyof Estado>(l: Lienzo, k: K, v: Estado[K]) {
  estadoDe(l)[k] = v;
  l.redibujar();
}

export const ponerGuias = (l: Lienzo, guias: readonly Guia[]) => poner(l, "guias", guias);
export const ponerMarquesina = (l: Lienzo, rect: Rect | null) => poner(l, "marquesina", rect);
export const ponerFantasma = (l: Lienzo, f: { figura: string; rect: Rect; punteado?: boolean } | null) =>
  poner(l, "fantasma", f ? { figura: f.figura, rect: f.rect, punteado: f.punteado ?? true } : null);
export const ponerConexion = (l: Lienzo, c: { desde: Punto; hasta: Punto; sobre: boolean } | null) => poner(l, "conexion", c);
export const ponerObjetivo = (l: Lienzo, id: string | null) => poner(l, "objetivo", id);
export const ponerPuertos = (l: Lienzo, p: { id: string; activo?: string | null } | null) =>
  poner(l, "puertos", p ? { id: p.id, activo: p.activo ?? null } : null);
export const ponerExtremoAgarrado = (l: Lienzo, e: { conector: string; cual: string } | null) => poner(l, "extremo", e);
export const ponerVeloRecorte = (l: Lienzo, rect: Rect | null) => poner(l, "velo", rect);
export function limpiarSuperposiciones(l: Lienzo): void {
  estados.set(l, vacio());
  l.redibujar();
}


const seleccionados = (l: Lienzo): Elemento[] =>
  l.seleccion.lista.map((id) => l.porId(id)).filter((e): e is Elemento => e !== undefined);

export function activarSuperposiciones(): () => void {
  const quitar = [
    registrarSuperposicion({
      id: "superposiciones:velo-recorte", orden: 100, espacio: "mundo",
      pintar(ctx, info, l) {
        const sel = estadoDe(l).velo;
        if (!sel) return;
        const c = info.camara, z = info.zoom;
        const vista = { x: c.x - c.ancho / z, y: c.y - c.alto / z, width: (c.ancho * 2) / z, height: (c.alto * 2) / z };
        pintarVeloRecorte(ctx, vista, sel, z, temaDe(info.tema));
      },
    }),
    registrarSuperposicion({
      id: "superposiciones:seleccion", orden: 200, espacio: "mundo",
      pintar(ctx, info, l) {
        const caja = cajaDeSeleccion(seleccionados(l));
        if (caja) pintarSeleccion(ctx, caja, info.zoom, temaDe(info.tema));
      },
    }),
    registrarSuperposicion({
      id: "superposiciones:manijas", orden: 300, espacio: "mundo",
      pintar(ctx, info, l) {
        if (l.herramienta !== "seleccionar") return;
        const sel = seleccionados(l);
        const r = cajaDeManijas(sel);
        if (!r) return;
        const t = temaDe(info.tema);
        pintarManijas(ctx, r, seleccionSoloTexto(sel), info.zoom, t);
        const esq = l.puntero ? giroEnEsquina(r, l.puntero.mundo, info.zoom) : null;
        if (esq) pintarFlechaGiro(ctx, r, esq, info.zoom, t);
      },
    }),
    registrarSuperposicion({
      id: "superposiciones:guias", orden: 500, espacio: "mundo",
      pintar(ctx, info, l) { pintarGuias(ctx, estadoDe(l).guias, info.zoom); },
    }),
    registrarSuperposicion({
      id: "superposiciones:conectores-seleccionados", orden: 400, espacio: "mundo",
      pintar(ctx, info, l) {
        const t = temaDe(info.tema), ag = estadoDe(l).extremo;
        for (const e of seleccionados(l)) {
          if (el.tipo(e) !== "connector") continue;
          pintarCodos(ctx, codosDe(e), info.zoom, t);
          pintarExtremos(ctx, e, ag && ag.conector === el.id(e) ? ag.cual : null, info.zoom, t);
        }
      },
    }),
    registrarSuperposicion({
      id: "superposiciones:gesto", orden: 600, espacio: "mundo",
      pintar(ctx, info, l) {
        const s = estadoDe(l), t = temaDe(info.tema), z = info.zoom;
        if (s.marquesina) pintarMarquesina(ctx, s.marquesina, z, t);
        if (s.fantasma) pintarFantasma(ctx, s.fantasma.figura, s.fantasma.rect, s.fantasma.punteado, z, t);
        const obj = s.objetivo ? l.porId(s.objetivo) : undefined;
        if (obj) pintarObjetivo(ctx, cajaVisual(obj), z, t);
        if (s.conexion) pintarConexion(ctx, s.conexion.desde, s.conexion.hasta, s.conexion.sobre, z, t);
      },
    }),
    registrarSuperposicion({
      id: "superposiciones:puertos", orden: 650, espacio: "mundo",
      pintar(ctx, info, l) {
        const p = estadoDe(l).puertos;
        if (!p || l.editandoId !== null) return;
        const e = l.porId(p.id);
        if (e && aceptaPuertos(e)) pintarPuertos(ctx, e, p.activo, info.zoom, temaDe(info.tema));
      },
    }),
  ];
  return () => quitar.forEach((f) => f());
}
