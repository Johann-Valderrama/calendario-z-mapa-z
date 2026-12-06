import { registrarSuperposicion, type Captura, type EventoPuntero, type Lienzo, type Muestra } from "../lienzo";
import { crear } from "../modelo";
import { caminoTinta, trazarCamino, type PuntoTinta } from "../tinta";
import { temaDe } from "../tema";
import { ajustesTinta, type AjustesTinta } from "./ajustes";


export interface OpcionesCapturaTinta {
  marcador: boolean;
  ajustes?: () => AjustesTinta;
  puntoDe?: (m: Muestra, t0: number, ev: EventoPuntero) => PuntoTinta;
  filtro?: (q: PuntoTinta, ultimo: PuntoTinta) => boolean;
}

const redondear = (v: number, d: number) => Math.round(v * 10 ** d) / 10 ** d;

export function puntoDeMuestra(m: Muestra, t0: number): PuntoTinta {
  const q: PuntoTinta = { x: redondear(m.mundo.x, 2), y: redondear(m.mundo.y, 2), p: redondear(m.presion, 4), ix: 0, iy: 0, t: redondear(Math.max(0, m.tiempo - t0), 1) };
  if (m.inclinacion) { q.ix = redondear(m.inclinacion.x, 4); q.iy = redondear(m.inclinacion.y, 4); }
  return q;
}

export const entraMuestra = (q: PuntoTinta, u: PuntoTinta): boolean => !(Math.hypot(q.x - u.x, q.y - u.y) < 0.3 && Math.abs(q.p - u.p) < 0.02);


interface Vivo { puntos: readonly PuntoTinta[]; ajustes: AjustesTinta; marcador: boolean }
const vivos = new WeakMap<Lienzo, Vivo>();
export const borradorDe = (l: Lienzo): Vivo | undefined => vivos.get(l);

export function activarTintaEnVivo(): () => void {
  return registrarSuperposicion({
    id: "herramientas:tinta-en-vivo", orden: 600, espacio: "mundo",
    pintar(ctx, info, l) {
      const v = vivos.get(l);
      if (!v) return;
      const cam = caminoTinta(v.puntos, { grosor: v.ajustes.grosor, marcador: v.marcador });
      if (!cam) return;
      const p = new Path2D();
      trazarCamino(p, cam);
      ctx.save();
      ctx.globalAlpha = v.marcador ? 0.35 : 1;
      ctx.fillStyle = v.ajustes.color ?? temaDe(info.tema).tinta;
      ctx.fill(p, "nonzero");
      ctx.restore();
    },
  });
}

export function terminarTrazo(l: Lienzo, pts: readonly PuntoTinta[], aj: AjustesTinta, marcador: boolean): string | null {
  const nuevo = crear.tinta(
    pts.map((q) => ({ x: q.x, y: q.y, p: q.p, tiltX: q.ix, tiltY: q.iy, t: q.t })),
    l.zSiguiente, aj.grosor, marcador, aj.color ?? undefined,
  );
  if (!nuevo) return null;
  l.editar("dibujar", (els) => [...els, nuevo]);
  l.seleccion.limpiar();
  return String(nuevo.id);
}

export function capturaTinta(l: Lienzo, ev: EventoPuntero, op: OpcionesCapturaTinta): Captura {
  const aj = (op.ajustes ?? ajustesTinta)();
  const hacer = op.puntoDe ?? ((m: Muestra, t0: number) => puntoDeMuestra(m, t0));
  const filtro = op.filtro ?? entraMuestra;
  const t0 = ev.tiempo;
  l.abrirGesto();
  const pts: PuntoTinta[] = [hacer(ev, t0, ev)];
  const ver = () => { vivos.set(l, { puntos: [...pts], ajustes: aj, marcador: op.marcador }); l.redibujar(); };
  const quitar = () => { vivos.delete(l); l.redibujar(); };
  ver();
  return {
    mover(e) {
      for (const m of e.muestras) {
        const q = hacer(m, t0, e);
        const u = pts[pts.length - 1];
        if (u && !filtro(q, u)) continue;
        pts.push(q);
      }
      ver();
    },
    soltar() {
      quitar();
      try { terminarTrazo(l, pts, aj, op.marcador); } finally { l.cerrarGesto("dibujar"); }
    },
    cancelar: quitar,
  };
}
