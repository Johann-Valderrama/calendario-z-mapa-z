import { ahora, type App } from "../app";
import type { CalEvent, TodoTask } from "../modelo";
import { colorDeHex, colorTituloEvento } from "../tema";
import { montarCrear } from "./crear-vista";
import { fundirCambios, tomarVistazo } from "./fundir";
import {
  anchoColumna, bloquesDelDia, cajaHorizontal, cssHorizontal, cssVertical, diaCorto, filaTodoElDia, GUTTER, horaInicialScroll,
  HORAS_COMPLETAS, yAhora, type BloqueEvento, type BloqueTarea, type Horas,
} from "./geometria";
import { montarMover } from "./mover-vista";

const COLOR_SIN_CALENDARIO = "#8C27F1";
const MS_LINEA_AHORA = 30_000;
const MS_SCROLL_INICIAL = 80;
const MS_DESPLEGAR = 150;

export interface OpcionesRejilla {
  horas?: Horas;
}

type Hijo = Node | string;
function el<K extends keyof HTMLElementTagNameMap>(tag: K, clase: string, hijos: Hijo[] = []): HTMLElementTagNameMap[K] {
  const e = document.createElement(tag);
  e.className = clase;
  e.append(...hijos);
  return e;
}
const px = (n: number) => `${n}px`;
const isoDia = (app: App, d: Date) => {
  const c = app.fechas.componentes(d);
  return `${c.year}-${String(c.month).padStart(2, "0")}-${String(c.day).padStart(2, "0")}`;
};

export function montarRejilla(contenedor: HTMLElement, app: App, o: OpcionesRejilla = {}): () => void {
  const horas = o.horas ?? HORAS_COMPLETAS;
  const encuadre = o.horas !== undefined;
  const raiz = el("section", "rj");
  raiz.dataset.vista = app.estado.mode;
  if (encuadre) raiz.dataset.encuadre = `${horas.lo}-${horas.hi}`;
  const cabecera = el("div", "rj-cabecera");
  const todoDia = el("div", "rj-todo-dia");
  const separador = el("div", "rj-separador");
  const scroll = el("div", "rj-scroll");
  const grid = el("div", "rj-grid");
  grid.dataset.rejillaGrid = "";
  scroll.append(grid);
  raiz.append(cabecera, todoDia, separador, scroll);
  contenedor.append(raiz);

  let expandida = false;
  const crear = montarCrear(app, grid, horas);
  let lineaAhora: HTMLElement | null = null;

  const colorDe = (e: CalEvent) => app.tienda.calendar(e.calendarId)?.bgColorHex ?? COLOR_SIN_CALENDARIO;
  const colores = (e: HTMLElement, hex: string) => {
    e.style.setProperty("--rj-color", colorDeHex(hex));
    e.style.setProperty("--rj-titulo-o", colorTituloEvento(hex, true));
    e.style.setProperty("--rj-titulo-c", colorTituloEvento(hex, false));
  };
  const abrirEvento = (evento: CalEvent, ancla: HTMLElement) => {
    app.estado.poner({ selectedEventId: evento.id, editingEventId: evento.id });
    app.ranuras.interactuar("abrir-evento", { evento, ancla });
  };

  const zoom = () => {
    raiz.style.setProperty("--rj-hh", px(app.estado.hourHeight));
    raiz.style.setProperty("--rj-fs", String(app.estado.fontScale));
  };

  const pintarCabecera = (dias: Date[], hoy: number) => {
    const botones = dias.map((dia, i) => {
      const b = el("button", "rj-dia", [
        el("span", "rj-dia-corto", [diaCorto(app.fechas, dia)]),
        el("span", "rj-dia-num", [app.fechas.dayNum(dia)]),
      ]);
      b.type = "button";
      b.dataset.dia = isoDia(app, dia);
      if (i === hoy) b.dataset.hoy = "";
      b.addEventListener("click", () => {
        app.estado.poner({ focusDate: dia });
        app.estado.setMode("day");
      });
      return b;
    });
    cabecera.replaceChildren(el("div", "rj-cabecera-gutter"), ...botones);
  };

  const alternarExpandida = () => {
    const antes = todoDia.offsetHeight;
    expandida = !expandida;
    pintarTodoDia(app.estado.diasVisibles());
    const despues = todoDia.offsetHeight;
    if (antes === despues || typeof todoDia.animate !== "function") return;
    todoDia.style.overflow = "hidden";
    const anim = todoDia.animate([{ height: px(antes) }, { height: px(despues) }], { duration: MS_DESPLEGAR, easing: "ease-out" });
    const soltar = () => todoDia.style.removeProperty("overflow");
    anim.addEventListener("finish", soltar);
    anim.addEventListener("cancel", soltar);
  };

  const pintarTodoDia = (dias: Date[]) => {
    const eventos = dias.map((d) => app.tienda.events(d).filter((e) => e.isAllDay));
    const tareas = dias.map((d) => app.ranuras.tareasDelDia(d).sinHora);
    const fila = filaTodoElDia(eventos, tareas, expandida);
    if (!fila) {
      todoDia.hidden = true;
      todoDia.replaceChildren();
      return;
    }
    todoDia.hidden = false;
    const fuente = app.ranuras.tareas;
    const columnas = fila.map((c, i) => {
      const col = el("div", "rj-todo-col");
      col.dataset.dia = isoDia(app, dias[i]);
      for (const e of c.eventos) col.append(pildora(e));
      for (const t of c.tareas) {
        const p = el("div", "rj-pastilla");
        p.dataset.tarea = t.id;
        fuente?.pintarPastilla(p, t, { compacta: false });
        col.append(p);
      }
      if (c.boton) {
        const b = el("button", "rj-mas", [expandida ? "− menos" : `+${c.exceso} más`]);
        b.type = "button";
        b.addEventListener("click", alternarExpandida);
        col.append(b);
      }
      return col;
    });
    todoDia.replaceChildren(el("div", "rj-todo-etiqueta", ["día"]), ...columnas);
  };

  const pildora = (e: CalEvent) => {
    const b = el("button", "rj-pildora", [el("span", "rj-pildora-punto"), el("span", "rj-pildora-titulo", [e.summary])]);
    b.type = "button";
    b.dataset.evento = e.id;
    colores(b, colorDe(e));
    if (app.estado.selectedEventId === e.id) b.dataset.seleccionado = "";
    if (e.pending) b.dataset.pendiente = "";
    b.addEventListener("click", () => abrirEvento(e, b));
    return b;
  };

  const pintarContenido = (d: HTMLElement, e: CalEvent, alto: number, etiqueta: string) => {
    const compacto = alto < 34;
    const hora = compacto ? app.fechas.timeShort(e.start) : etiqueta;
    const titulo = el("span", "rj-titulo", [e.summary]);
    if (!compacto && alto > 46) titulo.dataset.lineas = "2";
    const franja = d.querySelector(".rj-estirar");
    d.replaceChildren(el("span", "rj-barra"), el("span", "rj-texto", [titulo, el("span", "rj-hora", [hora])]), ...(franja ? [franja] : []));
    d.setAttribute("aria-label", `${e.summary}, ${hora}`);
    d.toggleAttribute("data-compacto", compacto);
  };
  const mover = montarMover(app, grid, pintarContenido);

  const bloqueEvento = (b: BloqueEvento, diaIdx: number) => {
    const e = b.evento;
    const d = el("div", "rj-bloque");
    pintarContenido(d, e, b.alto, `${app.fechas.timeShort(e.start)} – ${app.fechas.timeShort(e.end)}`);
    d.setAttribute("role", "button");
    d.dataset.evento = e.id;
    d.dataset.diaIdx = String(diaIdx);
    d.dataset.columna = String(b.columna);
    d.dataset.columnas = String(b.columnas);
    if (e.pending) d.dataset.pendiente = "";
    if (app.estado.selectedEventId === e.id) d.dataset.seleccionado = "";
    colores(d, colorDe(e));
    posicionar(d, diaIdx, b.columna, b.columnas);
    const v = cssVertical(b.inicioH, b.durH);
    d.style.top = v.top;
    d.style.height = v.height;
    d.addEventListener("click", (ev) => {
      ev.stopPropagation();
      abrirEvento(e, d);
    });
    mover.decorar(d, b, diaIdx);
    return d;
  };

  const bloqueTarea = (b: BloqueTarea, diaIdx: number) => {
    const t: TodoTask = b.tarea;
    const d = el("div", "rj-bloque-tarea");
    d.dataset.tarea = t.id;
    d.dataset.diaIdx = String(diaIdx);
    d.dataset.columna = String(b.columna);
    d.dataset.columnas = String(b.columnas);
    posicionar(d, diaIdx, b.columna, b.columnas);
    d.style.top = `calc(${b.inicioH} * var(--rj-hh))`;
    d.style.height = `max(26px, calc(${(t.durationMin ?? 30) / 60} * var(--rj-hh) - 1px))`;
    d.addEventListener("click", (ev) => ev.stopPropagation());
    const col = anchoColumna(grid.clientWidth, app.estado.diasVisibles().length);
    const { ancho } = cajaHorizontal(diaIdx, b.columna, b.columnas, col);
    app.ranuras.tareas?.pintarBloque(d, t, { alto: b.alto, ancho, fontScale: app.estado.fontScale });
    return d;
  };

  const posicionar = (d: HTMLElement, diaIdx: number, columna: number, columnas: number) => {
    const h = cssHorizontal(diaIdx, columna, columnas);
    d.style.left = h.left;
    d.style.width = h.width;
  };

  let fundirMs: number | null = null;
  const pintarGrid = (dias: Date[], hoy: number) => {
    const antes = fundirMs === null ? null : tomarVistazo(grid);
    const hijos: HTMLElement[] = [];
    for (let h = horas.lo; h <= horas.hi; h++) {
      const k = h - horas.lo;
      const linea = el("div", "rj-hora-linea");
      linea.style.top = `calc(${k} * var(--rj-hh))`;
      hijos.push(linea);
      if (h < horas.hi) {
        const etiqueta = el("div", "rj-hora-etiqueta", [String(h).padStart(2, "0")]);
        etiqueta.style.top = `calc(${k} * var(--rj-hh) - 6.5px)`;
        hijos.push(etiqueta);
      }
    }
    for (let i = 0; i <= dias.length; i++) {
      const v = el("div", i === 0 ? "rj-vertical rj-vertical-primera" : "rj-vertical");
      v.style.left = `calc(${GUTTER}px + ${i} * var(--rj-col))`;
      hijos.push(v);
    }
    if (hoy >= 0 && dias.length > 1) {
      const tinte = el("div", "rj-tinte-hoy");
      tinte.style.left = `calc(${GUTTER}px + ${hoy} * var(--rj-col))`;
      hijos.push(tinte);
    }
    dias.forEach((dia, i) => {
      const r = bloquesDelDia(app.fechas, dia, app.tienda.events(dia), app.ranuras.tareasDelDia(dia).conHora, horas, app.estado.hourHeight);
      for (const b of r.tareas) hijos.push(bloqueTarea(b, i));
      for (const b of r.eventos) hijos.push(bloqueEvento(b, i));
    });
    lineaAhora = el("div", "rj-ahora");
    hijos.push(lineaAhora, crear.elemento);
    grid.replaceChildren(...hijos);
    if (antes && fundirMs !== null) fundirCambios(grid, antes, fundirMs);
    pintarAhora();
  };

  const pintarAhora = () => {
    if (!lineaAhora) return;
    const n = ahora();
    const y = yAhora(app.fechas, n, horas, app.estado.hourHeight);
    if (y === null) {
      lineaAhora.replaceChildren();
      return;
    }
    const dias = app.estado.diasVisibles();
    const hoy = dias.findIndex((d) => app.fechas.isSameDay(d, n));
    const k = y / app.estado.hourHeight;
    const enY = (d: HTMLElement, menos: number) => (d.style.top = `calc(${k} * var(--rj-hh) - ${menos}px)`);
    const linea = el("div", "rj-ahora-linea");
    enY(linea, 0.5);
    const partes: HTMLElement[] = [linea];
    if (hoy >= 0) {
      const barra = el("div", "rj-ahora-barra");
      barra.style.left = `calc(${GUTTER}px + ${hoy} * var(--rj-col))`;
      enY(barra, 1.75);
      const punto = el("div", "rj-ahora-punto");
      punto.style.left = `calc(${GUTTER}px + ${hoy} * var(--rj-col) - 5.5px)`;
      enY(punto, 5);
      partes.push(barra, punto);
    }
    const marco = el("div", "rj-ahora-marco", [el("span", "rj-ahora-hora", [app.fechas.timeShort(n)])]);
    enY(marco, 8);
    partes.push(marco);
    lineaAhora.replaceChildren(...partes);
  };

  const pintar = () => {
    const dias = app.estado.diasVisibles();
    const n = ahora();
    const hoy = dias.findIndex((d) => app.fechas.isSameDay(d, n));
    raiz.style.setProperty("--rj-n", String(Math.max(1, dias.length)));
    grid.style.height = `calc(${horas.hi - horas.lo} * var(--rj-hh))`;
    pintarCabecera(dias, hoy);
    pintarTodoDia(dias);
    pintarGrid(dias, hoy);
  };

  if (encuadre) raiz.dataset.sinScroll = "";
  const medirBarra = () => raiz.style.setProperty("--rj-barra", px(scroll.offsetWidth - scroll.clientWidth));
  const observador = typeof ResizeObserver === "undefined" ? null : new ResizeObserver(medirBarra);
  observador?.observe(scroll);

  zoom();
  pintar();
  medirBarra();

  let quitarAnimacion: ReturnType<typeof setTimeout> | null = null;
  const suscripciones = [
    app.estado.suscribir((c) => {
      if (c.campos.has("hourHeight")) {
        if (c.animacion !== null) {
          raiz.style.setProperty("--rj-anim", `${c.animacion}s`);
          raiz.classList.add("rj-zoom-animado");
          if (quitarAnimacion) clearTimeout(quitarAnimacion);
          quitarAnimacion = setTimeout(() => raiz.classList.remove("rj-zoom-animado"), c.animacion * 1000 + 50);
        }
        zoom();
      }
      if (c.campos.has("focusDate") || c.campos.has("hourHeight") || c.campos.has("selectedEventId")) {
        fundirMs = c.campos.has("hourHeight") && c.animacion !== null ? c.animacion * 1000 : null;
        pintar();
        fundirMs = null;
      }
    }),
    app.tienda.suscribir((campos) => {
      if (campos.has("calendars") || campos.has("events") || campos.has("hidden")) pintar();
    }),
    app.ranuras.suscribirTareas(pintar),
  ];
  const reloj = setInterval(pintarAhora, MS_LINEA_AHORA);
  const scrollInicial = encuadre ? null : setTimeout(() => {
    scroll.scrollTop = horaInicialScroll(app.fechas, ahora()) * app.estado.hourHeight;
  }, MS_SCROLL_INICIAL);
  grid.addEventListener("click", (ev) => crear.clicDelFondo(ev));

  return () => {
    suscripciones.forEach((q) => q());
    crear.quitar();
    mover.quitar();
    clearInterval(reloj);
    if (scrollInicial) clearTimeout(scrollInicial);
    if (quitarAnimacion) clearTimeout(quitarAnimacion);
    observador?.disconnect();
    raiz.remove();
  };
}

