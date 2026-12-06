import { ahora, medirBarra, type App } from "../app";
import { cap } from "../fechas";
import type { CalEvent, TodoTask } from "../modelo";
import { colorDeHex, colorTituloEvento } from "../tema";
import { seccionesDeAgenda, type SeccionDia } from "./agenda";

const COLOR_DEFECTO = "#8C27F1";

const el = <K extends keyof HTMLElementTagNameMap>(tag: K, clase: string, texto?: string): HTMLElementTagNameMap[K] => {
  const e = document.createElement(tag);
  e.className = clase;
  if (texto !== undefined) e.textContent = texto;
  return e;
};

export function montarAgenda(contenedor: HTMLElement, app: App): () => void {
  const f = app.fechas;
  const seccion = el("section", "sfag-raiz");
  seccion.dataset.vista = "agenda";
  const lista = el("div", "sfag-lista");
  seccion.append(lista);
  contenedor.append(seccion);

  const filaEvento = (e: CalEvent, hora: string, oscuro: boolean): HTMLElement => {
    const cal = app.tienda.calendar(e.calendarId);
    const hex = cal?.bgColorHex ?? COLOR_DEFECTO;
    const b = el("button", "sfag-fila sfag-evento");
    b.type = "button";
    b.dataset.testid = "agenda-evento";
    b.dataset.eventoId = e.id;
    if (e.pending) b.dataset.pendiente = "";
    const barra = el("span", "sfag-barra");
    barra.style.background = colorDeHex(hex);
    const titulo = el("span", "sfag-titulo", e.summary);
    titulo.style.color = colorTituloEvento(hex, oscuro);
    b.append(el("span", "sfag-hora", hora), barra, titulo, el("span", "sfag-cal", cal?.summary ?? ""));
    b.addEventListener("click", () => app.ranuras.interactuar("abrir-evento", { evento: e, ancla: b }));
    return b;
  };

  const filaTarea = (t: TodoTask): HTMLElement => {
    const fila = el("div", "sfag-fila sfag-tarea");
    fila.dataset.testid = "agenda-tarea";
    const etiqueta = t.hasTime && t.due ? f.timeShort(t.due) : "tarea";
    const pastilla = el("div", "sfag-pastilla");
    app.ranuras.tareas?.pintarPastilla(pastilla, t, { compacta: false });
    fila.append(el("span", "sfag-hora", etiqueta), pastilla);
    return fila;
  };

  const seccionDia = (s: SeccionDia, hoy: Date, oscuro: boolean): HTMLElement => {
    const esHoy = f.isSameDay(s.dia, hoy);
    const d = el("div", "sfag-dia");
    d.dataset.testid = "agenda-dia";
    const p = f.componentes(s.dia);
    d.dataset.fecha = `${p.year}-${String(p.month).padStart(2, "0")}-${String(p.day).padStart(2, "0")}`;
    if (esHoy) d.dataset.hoy = "";
    const cab = el("div", "sfag-cab");
    cab.append(el("span", "sfag-num", f.dayNum(s.dia)), el("span", "sfag-etiqueta", cap(f.agendaDay(s.dia))));
    if (esHoy) cab.append(el("span", "sfag-hoy", "HOY"));
    d.append(cab);
    for (const e of s.todoElDia) d.append(filaEvento(e, "todo el día", oscuro));
    for (const t of s.tareas) d.append(filaTarea(t));
    for (const e of s.conHora) d.append(filaEvento(e, `${f.timeShort(e.start)} – ${f.timeShort(e.end)}`, oscuro));
    d.append(el("div", "sfag-linea"));
    return d;
  };

  const pintar = () => {
    const hoy = ahora();
    const oscuro = app.preferencias.actual.dark;
    const secciones = seccionesDeAgenda(f, app.estado.focusDate, (dia) => app.tienda.events(dia), (dia) => app.ranuras.tareasDelDia(dia));
    lista.replaceChildren(...secciones.map((s) => seccionDia(s, hoy, oscuro)), el("div", "sfag-relleno"));
  };

  const quitar = [
    medirBarra(seccion),
    app.estado.suscribir((c) => {
      if (!c.campos.has("focusDate")) return;
      pintar();
      seccion.scrollTop = 0;
    }),
    app.tienda.suscribir(pintar),
    app.ranuras.suscribirTareas(pintar),
    app.preferencias.suscribir((claves) => claves.has("dark") && pintar()),
  ];
  pintar();
  return () => {
    quitar.forEach((q) => q());
    seccion.remove();
  };
}
