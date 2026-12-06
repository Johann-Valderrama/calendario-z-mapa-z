import {
  registrarFiltroPintado, registrarSuperposicion, type Captura, type Herramienta, type Lienzo, type Punto,
} from "../lienzo";
import { el } from "../modelo";
import { huerfanos } from "../ruteo-conector";
import { conAlfa, temaDe } from "../tema";
import { ajustesGoma, textoGoma } from "./ajustes";
import { mostrarAviso } from "./aviso";
import { alcanzados, radioMundo, radioPantalla } from "./regla";


export const ID_GOMA = "eraser";
const DURACION_S = 0.2;

const estado = {
  marcados: new Set<string>(),
  desvaneciendo: new Map<string, number>(),
  reloj: undefined as ReturnType<typeof setInterval> | undefined,
};

const SVG_PUNTO = '<svg xmlns="http://www.w3.org/2000/svg" width="9" height="9"><circle cx="4.5" cy="4.5" r="2.4" fill="black" stroke="white" stroke-width="1.2"/></svg>';
export const CURSOR_PUNTO_FINO = `url("data:image/svg+xml,${encodeURIComponent(SVG_PUNTO)}") 4 4, crosshair`;

export const marcadosPorLaGoma = (): ReadonlySet<string> => estado.marcados;
export const desvaneciendoAhora = (): ReadonlyMap<string, number> => estado.desvaneciendo;

export function marcarGoma(l: Lienzo, w: Punto, quitando: boolean): boolean {
  const g = ajustesGoma();
  const tocados = alcanzados(l.elementos, w, radioMundo(g, l.camara.zoom), g.alcance);
  let cambio = false;
  for (const id of tocados) {
    if (quitando) { if (estado.marcados.delete(id)) cambio = true; }
    else if (!estado.marcados.has(id)) { estado.marcados.add(id); cambio = true; }
  }
  if (cambio) l.redibujar();
  return cambio;
}

function borrarDeVerdad(l: Lienzo, ids: ReadonlySet<string>): void {
  l.editar("borrar", (els) => {
    let out = els.filter((e) => !ids.has(el.id(e)));
    const h = huerfanos(out);
    out = out.filter((e) => !h.has(el.id(e)));
    return out;
  });
}

export function cerrarDesvanecido(l: Lienzo): void {
  clearInterval(estado.reloj);
  estado.reloj = undefined;
  const ids = new Set(estado.desvaneciendo.keys());
  estado.desvaneciendo.clear();
  if (ids.size > 0) borrarDeVerdad(l, ids);
  l.redibujar();
}

export function confirmarGoma(l: Lienzo, marcados: ReadonlySet<string>): void {
  if (marcados.size === 0) return;
  cerrarDesvanecido(l);
  const enteros = [...marcados].filter((id) => l.porId(id) !== undefined);
  if (enteros.length === 0) return;
  for (const id of enteros) estado.desvaneciendo.set(id, 0);
  l.redibujar();
  let t = 0;
  estado.reloj = setInterval(() => {
    t += 1 / 60;
    if (t >= DURACION_S) { cerrarDesvanecido(l); return; }
    const p = 1 - (1 - t / DURACION_S) ** 2;
    for (const k of estado.desvaneciendo.keys()) estado.desvaneciendo.set(k, p);
    l.redibujar();
  }, 1000 / 60);
}

function capturaGoma(l: Lienzo, alt0: boolean, w0: Punto): Captura {
  cerrarDesvanecido(l);
  estado.marcados = new Set();
  marcarGoma(l, w0, alt0);
  return {
    cursor: CURSOR_PUNTO_FINO,
    mover(ev) { for (const m of ev.muestras) marcarGoma(l, m.mundo, ev.mods.alt); l.redibujar(); },
    soltar() {
      const m = estado.marcados;
      estado.marcados = new Set();
      confirmarGoma(l, m);
    },
    cancelar() { estado.marcados = new Set(); l.redibujar(); },
  };
}

export function herramientaGoma(): Herramienta {
  return {
    id: ID_GOMA, nombre: "Goma", tecla: "e", grupo: "tinta", orden: 18, cursor: CURSOR_PUNTO_FINO,
    activar(l) { const g = ajustesGoma(); mostrarAviso(l, textoGoma(g), g.grosor); },
    pulsar(ev, l) { return ev.boton === 0 ? capturaGoma(l, ev.mods.alt, ev.mundo) : null; },
    sobrevolar(_ev, l) { l.redibujar(); return null; },
  };
}

export function filtroGoma(): () => void {
  return registrarFiltroPintado((e) => {
    const id = el.id(e);
    const p = estado.desvaneciendo.get(id);
    if (p !== undefined) { const vida = 1 - p; return { alfa: vida, escala: 0.82 + 0.18 * vida }; }
    return estado.marcados.has(id) ? { alfa: 0.18 } : null;
  });
}

export function superposicionDisco(): () => void {
  return registrarSuperposicion({
    id: "goma:disco", orden: 900, espacio: "pantalla",
    pintar(ctx, info, l) {
      if (l.herramienta !== ID_GOMA || !l.puntero) return;
      const t = temaDe(info.tema), p = l.puntero.pantalla;
      const r = radioPantalla(ajustesGoma(), l.camara.zoom);
      const borrando = l.hayGesto;
      const vivo = borrando ? t.roles.risk.trazo.color : t.acento;
      ctx.save();
      ctx.beginPath();
      ctx.ellipse(p.x, p.y, r, r, 0, 0, Math.PI * 2);
      ctx.fillStyle = conAlfa(vivo, borrando ? 0.16 : 0.07);
      ctx.fill();
      ctx.lineWidth = 3.5;
      ctx.strokeStyle = "rgba(0,0,0,0.28)";
      ctx.stroke();
      ctx.lineWidth = 1.6;
      ctx.strokeStyle = vivo;
      ctx.stroke();
      ctx.beginPath();
      ctx.ellipse(p.x, p.y, Math.max(0, r - 1.4), Math.max(0, r - 1.4), 0, 0, Math.PI * 2);
      ctx.lineWidth = 0.75;
      ctx.strokeStyle = "rgba(255,255,255,0.5)";
      ctx.stroke();
      if (r > 9) {
        ctx.beginPath();
        ctx.ellipse(p.x, p.y, 1.5, 1.5, 0, 0, Math.PI * 2);
        ctx.fillStyle = conAlfa(vivo, 0.9);
        ctx.fill();
      }
      ctx.restore();
    },
  });
}

export function olvidarDesvanecido(l: Lienzo): void {
  clearInterval(estado.reloj);
  estado.reloj = undefined;
  estado.desvaneciendo.clear();
  estado.marcados = new Set();
  l.redibujar();
}
