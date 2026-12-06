import type { App } from "../app";
import type { CalEvent } from "../modelo";
import { anchoColumna, cssHorizontal, cssVertical, type BloqueEvento } from "./geometria";
import { altoPrevio, etiquetaPrevia, previa, rangoAlSoltar, superaUmbral, type Previa, type TipoGesto } from "./mover";

export type PintarContenido = (d: HTMLElement, e: CalEvent, alto: number, etiqueta: string) => void;

export interface MoverEnGrid {
  decorar(d: HTMLElement, b: BloqueEvento, diaIdx: number): void;
  quitar(): void;
}

interface Gesto {
  tipo: TipoGesto;
  id: string;
  diaIdx: number;
  puntero: number;
  cx: number;
  cy: number;
  activo: boolean;
  previa: Previa | null;
}

export function montarMover(app: App, grid: HTMLElement, pintarContenido: PintarContenido): MoverEnGrid {
  const bases = new WeakMap<HTMLElement, { b: BloqueEvento; diaIdx: number }>();
  let gesto: Gesto | null = null;
  let tragarClic = false;

  const bloqueDe = (g: Gesto) =>
    grid.querySelector<HTMLElement>(`.rj-bloque[data-evento="${CSS.escape(g.id)}"][data-dia-idx="${g.diaIdx}"]`);

  const aplicar = (d: HTMLElement, p: Previa | null) => {
    const base = bases.get(d);
    if (!base) return;
    const { b, diaIdx } = base;
    const mover = p?.tipo === "mover";
    const h = cssHorizontal(diaIdx + (mover ? p.dDias : 0), b.columna, b.columnas);
    const v = cssVertical(b.inicioH + (mover ? p.dMin / 60 : 0), b.durH, p?.tipo === "estirar" ? p.dMin : 0);
    d.style.left = h.left;
    d.style.top = v.top;
    d.style.height = v.height;
    if (p) {
      d.dataset.activo = "";
      d.dataset.gesto = p.tipo;
    } else {
      delete d.dataset.activo;
      delete d.dataset.gesto;
    }
    pintarContenido(d, b.evento, p ? altoPrevio(b.alto, p, app.estado.hourHeight) : b.alto, etiquetaPrevia(app.fechas, b.evento, p));
  };

  const alBajar = (ev: PointerEvent) => {
    tragarClic = false;
    if (ev.button !== 0) return;
    const t = ev.target instanceof Element ? ev.target : null;
    const d = t?.closest<HTMLElement>(".rj-bloque");
    if (!t || !d || !bases.has(d)) return;
    gesto = {
      tipo: t.closest(".rj-estirar") ? "estirar" : "mover",
      id: d.dataset.evento ?? "", diaIdx: bases.get(d)!.diaIdx,
      puntero: ev.pointerId, cx: ev.clientX, cy: ev.clientY, activo: false, previa: null,
    };
  };

  const alMover = (ev: PointerEvent) => {
    const g = gesto;
    if (!g || ev.pointerId !== g.puntero) return;
    const dx = ev.clientX - g.cx, dy = ev.clientY - g.cy;
    if (!g.activo) {
      if (!superaUmbral(g.tipo, dx, dy)) return;
      g.activo = true;
      tragarClic = true;
      grid.setPointerCapture(ev.pointerId);
    }
    const e = app.tienda.event(g.id);
    if (!e || e.pending) return;
    const dias = app.estado.diasVisibles().length;
    const p = previa(g.tipo, dx, dy, anchoColumna(grid.clientWidth, dias), g.diaIdx, dias, app.estado.hourHeight);
    const cambio = !g.previa || g.previa.dDias !== p.dDias || g.previa.dMin !== p.dMin;
    g.previa = p;
    if (g.tipo === "mover" && app.estado.selectedEventId !== g.id) app.estado.poner({ selectedEventId: g.id });
    if (cambio) {
      const d = bloqueDe(g);
      if (d) aplicar(d, p);
    }
  };

  const terminar = (ev: PointerEvent, escribir: boolean) => {
    const g = gesto;
    if (!g || ev.pointerId !== g.puntero) return;
    gesto = null;
    if (!g.activo) return;
    const d = bloqueDe(g);
    if (d) aplicar(d, null);
    const e = app.tienda.event(g.id);
    if (!escribir || !e || !g.previa) return;
    const r = rangoAlSoltar(app.fechas, e, g.previa);
    if (r) void app.escrituras.moverEvento(e, r.start, r.end);
  };
  const alSoltar = (ev: PointerEvent) => terminar(ev, true);
  const alCancelar = (ev: PointerEvent) => terminar(ev, false);

  const alClic = (ev: MouseEvent) => {
    const enFranja = ev.target instanceof Element && ev.target.closest(".rj-estirar") !== null;
    if (!tragarClic && !enFranja) return;
    tragarClic = false;
    ev.stopImmediatePropagation();
  };

  grid.addEventListener("pointerdown", alBajar);
  grid.addEventListener("pointermove", alMover);
  grid.addEventListener("pointerup", alSoltar);
  grid.addEventListener("pointercancel", alCancelar);
  grid.addEventListener("click", alClic, true);

  return {
    decorar(d, b, diaIdx) {
      bases.set(d, { b, diaIdx });
      const franja = document.createElement("span");
      franja.className = "rj-estirar";
      d.append(franja);
      const g = gesto;
      if (g?.previa && g.id === b.evento.id && g.diaIdx === diaIdx) aplicar(d, g.previa);
    },
    quitar() {
      grid.removeEventListener("pointerdown", alBajar);
      grid.removeEventListener("pointermove", alMover);
      grid.removeEventListener("pointerup", alSoltar);
      grid.removeEventListener("pointercancel", alCancelar);
      grid.removeEventListener("click", alClic, true);
    },
  };
}
