import type { App } from "../app";
import { anchoColumna, GUTTER, type Horas } from "./geometria";
import {
  borradorDeFantasma, DISTANCIA_MINIMA_ARRASTRE, etiquetaMinutos, fantasmaArrastre, fantasmaDobleClic, type Fantasma,
} from "./crear";

export interface CrearEnGrid {
  readonly elemento: HTMLElement;
  clicDelFondo(ev: MouseEvent): void;
  quitar(): void;
}

export const MS_DOBLE_CLIC = 500;

const sobreBloque = (t: EventTarget | null) => t instanceof Element && t.closest(".rj-bloque, .rj-bloque-tarea") !== null;

export function montarCrear(app: App, grid: HTMLElement, horas: Horas): CrearEnGrid {
  let fantasma: Fantasma | null = null;
  let arrastre: { id: number; x0: number; y0: number; cx: number; cy: number; activo: boolean } | null = null;
  let tragarClic = false;
  let espera: ReturnType<typeof setTimeout> | null = null;
  const cancelarEspera = () => {
    if (espera !== null) clearTimeout(espera);
    espera = null;
  };

  const elemento = document.createElement("div");
  elemento.className = "rj-fantasma";
  elemento.hidden = true;
  const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
  svg.setAttribute("class", "rj-fantasma-borde");
  const rect = document.createElementNS("http://www.w3.org/2000/svg", "rect");
  svg.append(rect);
  const etiqueta = document.createElement("span");
  etiqueta.className = "rj-fantasma-etiqueta";
  elemento.append(svg, etiqueta);

  const pintar = () => {
    if (!fantasma) {
      elemento.hidden = true;
      return;
    }
    const f = fantasma;
    elemento.hidden = false;
    elemento.dataset.dia = String(f.diaIdx);
    elemento.dataset.inicioMin = String(f.inicioMin);
    elemento.dataset.finMin = String(f.finMin);
    elemento.style.left = `calc(${GUTTER}px + ${f.diaIdx} * var(--rj-col) + 2px)`;
    elemento.style.top = `calc(${f.inicioMin / 60 - horas.lo} * var(--rj-hh))`;
    elemento.style.height = `max(16px, calc(${(f.finMin - f.inicioMin) / 60} * var(--rj-hh)))`;
    etiqueta.textContent = `${etiquetaMinutos(f.inicioMin)} – ${etiquetaMinutos(f.finMin)}`;
  };

  const punto = (ev: MouseEvent) => {
    const r = grid.getBoundingClientRect();
    return { x: ev.clientX - r.left, y: ev.clientY - r.top };
  };
  const medidas = () => {
    const dias = app.estado.diasVisibles();
    return { dias, col: anchoColumna(grid.clientWidth, dias.length), hh: app.estado.hourHeight };
  };

  const alDobleClic = (ev: MouseEvent) => {
    if (sobreBloque(ev.target)) return;
    cancelarEspera();
    const p = punto(ev);
    const { dias, col, hh } = medidas();
    const f = fantasmaDobleClic(p.x, p.y, col, dias.length, hh, horas.lo);
    const cal = f ? app.tienda.defaultWritableCalendar() : null;
    if (!f || !cal) return;
    fantasma = f;
    pintar();
    app.estado.poner({ draft: borradorDeFantasma(f, dias, cal.id) });
  };

  const alBajar = (ev: PointerEvent) => {
    tragarClic = false;
    if (ev.button !== 0 || sobreBloque(ev.target)) return;
    const p = punto(ev);
    arrastre = { id: ev.pointerId, x0: p.x, y0: p.y, cx: ev.clientX, cy: ev.clientY, activo: false };
    grid.setPointerCapture(ev.pointerId);
  };
  const alMover = (ev: PointerEvent) => {
    const a = arrastre;
    if (!a || ev.pointerId !== a.id) return;
    if (!a.activo && Math.hypot(ev.clientX - a.cx, ev.clientY - a.cy) < DISTANCIA_MINIMA_ARRASTRE) return;
    a.activo = true;
    const { dias, col, hh } = medidas();
    const f = fantasmaArrastre(a.x0, a.y0, punto(ev).y, col, dias.length, hh, horas.lo);
    if (!f) return;
    fantasma = f;
    pintar();
  };
  const alSoltar = (ev: PointerEvent) => {
    const a = arrastre;
    if (!a || ev.pointerId !== a.id) return;
    arrastre = null;
    if (!a.activo) return;
    tragarClic = true;
    const cal = app.tienda.defaultWritableCalendar();
    if (!fantasma || !cal) {
      fantasma = null;
      pintar();
      return;
    }
    app.estado.poner({ draft: borradorDeFantasma(fantasma, app.estado.diasVisibles(), cal.id) });
  };
  const alCancelar = (ev: PointerEvent) => {
    if (!arrastre || ev.pointerId !== arrastre.id) return;
    const activo = arrastre.activo;
    arrastre = null;
    if (activo && app.estado.draft === null) {
      fantasma = null;
      pintar();
    }
  };

  grid.addEventListener("dblclick", alDobleClic);
  grid.addEventListener("pointerdown", alBajar);
  grid.addEventListener("pointermove", alMover);
  grid.addEventListener("pointerup", alSoltar);
  grid.addEventListener("pointercancel", alCancelar);

  const quitarEstado = app.estado.suscribir((c) => {
    if (c.campos.has("draft") && app.estado.draft === null && fantasma) {
      fantasma = null;
      pintar();
    }
  });

  return {
    elemento,
    clicDelFondo(ev) {
      if (tragarClic) return;
      cancelarEspera();
      if (ev.detail >= 2) return;
      espera = setTimeout(() => {
        espera = null;
        app.estado.poner({ selectedEventId: null, editingEventId: null });
      }, MS_DOBLE_CLIC);
    },
    quitar() {
      cancelarEspera();
      quitarEstado();
      grid.removeEventListener("dblclick", alDobleClic);
      grid.removeEventListener("pointerdown", alBajar);
      grid.removeEventListener("pointermove", alMover);
      grid.removeEventListener("pointerup", alSoltar);
      grid.removeEventListener("pointercancel", alCancelar);
    },
  };
}
