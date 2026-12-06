import type { App } from "../app";
import { ahora } from "../app";
import type { TodoTask } from "../modelo";
import { todoistDe, type EstadoTodoist } from "../todoist";
import {
  accionDeSoltar, chipDeFecha, columnasDelTablero, insigniaDeProyecto, nombreDeProyecto, type Columna,
} from "./columnas";
import { iconoCirculo, iconoCirculoHecho, iconoPalomita, iconoReloj } from "./iconos";

const NS = "http://www.w3.org/2000/svg";
const UMBRAL_ARRASTRE = 4;

const el = <K extends keyof HTMLElementTagNameMap>(tag: K, clase: string, texto?: string): HTMLElementTagNameMap[K] => {
  const e = document.createElement(tag);
  e.className = clase;
  if (texto !== undefined) e.textContent = texto;
  return e;
};

interface Arrastre {
  id: string;
  tarjeta: HTMLElement;
  pointerId: number;
  x0: number;
  y0: number;
  dx: number;
  dy: number;
  fantasma: HTMLElement | null;
  destino: string | null;
}

export function montarKanban(contenedor: HTMLElement, app: App): () => void {
  const raiz = el("section", "sfkb-raiz");
  raiz.dataset.vista = "kanban";
  const tablero = el("div", "sfkb-tablero");
  raiz.append(tablero);
  contenedor.append(raiz);

  const td = (): EstadoTodoist | null => todoistDe(app);
  let columnas: Columna[] = [];
  let arrastre: Arrastre | null = null;
  let repintarAlSoltar = false;

  const tarjeta = (t: TodoTask, hecha: boolean): HTMLElement => {
    const estado = td();
    const proyectos = estado?.projects ?? [];
    const card = el("article", "sfkb-tarjeta");
    card.dataset.testid = "kanban-tarjeta";
    card.dataset.tareaId = t.id;
    if (hecha) card.dataset.hecha = "";
    if (t.pendingDone) card.dataset.pendiente = "";

    if (hecha) {
      const b = el("button", "sfkb-reabrir");
      b.type = "button";
      b.title = "Reabrir (regresa al Backlog)";
      b.dataset.testid = "kanban-reabrir";
      const disco = el("span", "");
      disco.append(iconoPalomita());
      b.append(disco);
      b.addEventListener("click", () => void td()?.reopenTask(t, null));
      card.append(b);
    } else {
      const b = el("button", "sfkb-check");
      b.type = "button";
      b.title = "Completar en Todoist";
      b.dataset.testid = "kanban-completar";
      b.dataset.prio = String(t.priority);
      const aro = iconoCirculo();
      aro.classList.add("sfkb-aro");
      const lleno = iconoCirculoHecho();
      lleno.classList.add("sfkb-lleno");
      b.append(aro, lleno);
      b.addEventListener("click", () => void td()?.completeTask(t));
      card.append(b);
    }

    const cuerpo = el("div", "sfkb-cuerpo");
    cuerpo.append(el("div", "sfkb-texto", t.content));
    const chip = hecha ? null : chipDeFecha(t, app.fechas, ahora());
    if (chip) {
      const c = el("div", "sfkb-chip");
      c.dataset.tono = chip.tono;
      c.dataset.testid = "kanban-chip";
      c.append(iconoReloj(), el("span", "", chip.texto));
      cuerpo.append(c);
    }
    const proyecto = el("span", "sfkb-proyecto", insigniaDeProyecto(t, proyectos));
    proyecto.title = nombreDeProyecto(t, proyectos);
    card.append(cuerpo, proyecto);
    return card;
  };

  const columna = (col: Columna): HTMLElement => {
    const n = col.tareas.length;
    const excedeWip = col.wip !== undefined && n > col.wip;
    const excedeTope = col.tope !== undefined && n > col.tope;
    const sec = el("section", "sfkb-columna");
    sec.dataset.testid = "kanban-columna";
    sec.dataset.columnaId = col.id;
    sec.dataset.n = String(n);
    if (excedeWip) sec.dataset.wipExcedido = "";

    const cab = el("div", "sfkb-cab");
    cab.append(el("span", "sfkb-emoji", col.emoji), el("span", "sfkb-titulo", col.titulo.toUpperCase()));
    if (excedeWip && col.wip !== undefined) {
      const i = el("span", "sfkb-insignia", `${n}/${col.wip}`);
      i.dataset.testid = "kanban-insignia";
      cab.append(i);
    } else {
      const c = el("span", "sfkb-n", String(n));
      if (excedeTope) c.dataset.topeExcedido = "";
      c.dataset.testid = "kanban-conteo";
      cab.append(c);
    }
    if (excedeTope) cab.append(el("span", "sfkb-triage", "triage"));

    const pila = el("div", "sfkb-pila");
    if (n === 0) {
      const v = el("div", "sfkb-vacio", col.hecha ? "Nada aún hoy" : "Arrastra aquí");
      const svg = document.createElementNS(NS, "svg");
      svg.setAttribute("aria-hidden", "true");
      svg.append(document.createElementNS(NS, "rect"));
      v.prepend(svg);
      pila.append(v);
    }
    for (const t of col.tareas) pila.append(tarjeta(t, col.hecha));
    pila.append(el("div", "sfkb-zona"));
    sec.append(cab, pila);
    return sec;
  };

  const pintar = () => {
    if (arrastre?.fantasma) { repintarAlSoltar = true; return; }
    const e = td();
    const desplazamientos = new Map<string, number>();
    for (const c of tablero.querySelectorAll<HTMLElement>(".sfkb-columna")) desplazamientos.set(c.dataset.columnaId ?? "", c.querySelector(".sfkb-pila")?.scrollTop ?? 0);
    const izquierda = tablero.scrollLeft;
    columnas = columnasDelTablero(e?.sections ?? [], e?.allTasks ?? [], e?.doneToday ?? []);
    tablero.replaceChildren(...columnas.map(columna));
    tablero.scrollLeft = izquierda;
    for (const c of tablero.querySelectorAll<HTMLElement>(".sfkb-columna")) {
      const y = desplazamientos.get(c.dataset.columnaId ?? "");
      if (y) { const pila = c.querySelector<HTMLElement>(".sfkb-pila"); if (pila) pila.scrollTop = y; }
    }
  };

  const columnaBajo = (x: number, y: number): HTMLElement | null => {
    for (const c of tablero.querySelectorAll<HTMLElement>(".sfkb-columna")) {
      const r = c.getBoundingClientRect();
      if (x >= r.left && x < r.right && y >= r.top && y < r.bottom) return c;
    }
    return null;
  };

  const marcarDestino = (id: string | null) => {
    for (const c of tablero.querySelectorAll<HTMLElement>(".sfkb-columna")) {
      if (c.dataset.columnaId === id) c.dataset.destino = ""; else delete c.dataset.destino;
    }
  };

  const terminar = () => {
    const a = arrastre;
    if (!a) return;
    window.removeEventListener("pointermove", alMover);
    window.removeEventListener("pointerup", alSoltar);
    window.removeEventListener("pointercancel", alCancelar);
    window.removeEventListener("keydown", alTecla, true);
    arrastre = null;
    a.fantasma?.remove();
    delete a.tarjeta.dataset.origen;
    delete raiz.dataset.arrastrando;
    marcarDestino(null);
    try { a.tarjeta.releasePointerCapture(a.pointerId); } catch { }
    if (a.fantasma) {
      const frenar = (ev: Event) => ev.stopPropagation();
      a.tarjeta.addEventListener("click", frenar, { capture: true, once: true });
      setTimeout(() => a.tarjeta.removeEventListener("click", frenar, true), 0);
    }
    if (repintarAlSoltar) { repintarAlSoltar = false; pintar(); }
  };

  const alMover = (ev: PointerEvent) => {
    const a = arrastre;
    if (!a || ev.pointerId !== a.pointerId) return;
    if (!a.fantasma) {
      if (Math.hypot(ev.clientX - a.x0, ev.clientY - a.y0) < UMBRAL_ARRASTRE) return;
      const r = a.tarjeta.getBoundingClientRect();
      const f = a.tarjeta.cloneNode(true) as HTMLElement;
      f.classList.add("sfkb-fantasma");
      f.removeAttribute("data-testid");
      f.style.width = `${r.width}px`;
      document.body.append(f);
      a.fantasma = f;
      a.dx = a.x0 - r.left;
      a.dy = a.y0 - r.top;
      a.tarjeta.dataset.origen = "";
      raiz.dataset.arrastrando = "";
      try { a.tarjeta.setPointerCapture(a.pointerId); } catch { }
    }
    a.fantasma.style.left = `${ev.clientX - a.dx}px`;
    a.fantasma.style.top = `${ev.clientY - a.dy}px`;
    const bajo = columnaBajo(ev.clientX, ev.clientY);
    a.destino = bajo?.dataset.columnaId ?? null;
    marcarDestino(a.destino);
  };

  const alSoltar = (ev: PointerEvent) => {
    const a = arrastre;
    if (!a || ev.pointerId !== a.pointerId) return;
    const destino = a.fantasma ? columnas.find((c) => c.id === a.destino) : undefined;
    terminar();
    const e = td();
    if (!destino || !e) return;
    const accion = accionDeSoltar(a.id, destino, e.doneToday, e.allTasks, e.sections);
    if (!accion) return;
    if (accion.tipo === "reabrir") void e.reopenTask(accion.tarea, accion.columna);
    else if (accion.tipo === "completar") void e.completeTask(accion.tarea);
    else void e.moveTask(accion.tarea, accion.columna);
  };

  const alCancelar = (ev: PointerEvent) => { if (arrastre && ev.pointerId === arrastre.pointerId) terminar(); };
  const alTecla = (ev: KeyboardEvent) => {
    if (ev.key !== "Escape" || !arrastre?.fantasma) return;
    ev.preventDefault();
    ev.stopPropagation();
    terminar();
  };

  tablero.addEventListener("pointerdown", (ev) => {
    if (ev.button !== 0 || arrastre) return;
    const card = (ev.target as Element).closest<HTMLElement>(".sfkb-tarjeta");
    if (!card?.dataset.tareaId || !tablero.contains(card)) return;
    arrastre = { id: card.dataset.tareaId, tarjeta: card, pointerId: ev.pointerId, x0: ev.clientX, y0: ev.clientY, dx: 0, dy: 0, fantasma: null, destino: null };
    window.addEventListener("pointermove", alMover);
    window.addEventListener("pointerup", alSoltar);
    window.addEventListener("pointercancel", alCancelar);
    window.addEventListener("keydown", alTecla, true);
  });

  const quitar = [td()?.suscribir(pintar)];
  pintar();
  return () => {
    for (const q of quitar) q?.();
    terminar();
    raiz.remove();
  };
}
