import { ahora, infoModo, type App } from "../app";
import type { CalEvent, TodoTask } from "../modelo";
import { colorDeHex, colorTituloEvento } from "../tema";
import { contenidoDeCelda } from "./contenido-celda";
import "./vista-mes.css";

const DIAS = ["lun", "mar", "mié", "jue", "vie", "sáb", "dom"];
const COLOR_DEFECTO = "#8C27F1";

const el = <K extends keyof HTMLElementTagNameMap>(tag: K, clase: string, texto?: string): HTMLElementTagNameMap[K] => {
  const e = document.createElement(tag);
  e.className = clase;
  if (texto !== undefined) e.textContent = texto;
  return e;
};
const dos = (n: number) => String(n).padStart(2, "0");

export function montarVistaMes(contenedor: HTMLElement, app: App): () => void {
  const { fechas } = app;
  const raiz = el("section", "sfcal-mes");
  raiz.dataset.vista = "month";
  const cabecera = el("div", "sfcal-mes__cabecera");
  for (const d of DIAS) cabecera.append(el("span", "", d));
  const rejilla = el("div", "sfcal-mes__rejilla");
  raiz.append(cabecera, el("div", "sfcal-mes__linea"), rejilla);
  contenedor.append(raiz);

  const irAlDia = (dia: Date) => {
    app.estado.poner({ focusDate: dia });
    app.estado.setMode("day");
  };

  const pildora = (e: CalEvent, oscuro: boolean): HTMLButtonElement => {
    const hex = app.tienda.calendar(e.calendarId)?.bgColorHex ?? COLOR_DEFECTO;
    const b = el("button", "sfcal-mes__pildora");
    b.type = "button";
    b.dataset.testid = "mes-pildora";
    b.dataset.eventoId = e.id;
    b.style.setProperty("--cal", colorDeHex(hex));
    if (e.isAllDay) {
      b.dataset.todoElDia = "";
      b.style.setProperty("--titulo", colorTituloEvento(hex, oscuro));
      b.append(el("span", "sfcal-mes__punto"));
    } else {
      b.append(el("span", "sfcal-mes__hora", fechas.timeShort(e.start)));
    }
    b.append(el("span", "sfcal-mes__titulo", e.summary));
    if (e.pending) b.dataset.pendiente = "";
    b.addEventListener("click", () => {
      app.estado.poner({ selectedEventId: e.id });
      app.ranuras.interactuar("abrir-evento", { evento: e, ancla: b });
    });
    b.addEventListener("dblclick", (ev) => ev.stopPropagation());
    return b;
  };

  const tarea = (t: TodoTask): HTMLElement => {
    const c = el("div", "sfcal-mes__tarea");
    c.dataset.testid = "mes-tarea";
    app.ranuras.tareas?.pintarPastilla(c, t, { compacta: true });
    return c;
  };

  const celda = (dia: Date, mes: number, hoy: Date, oscuro: boolean): HTMLElement => {
    const c = el("div", "sfcal-mes__celda");
    const p = fechas.componentes(dia);
    c.dataset.testid = "mes-celda";
    c.dataset.dia = `${p.year}-${dos(p.month)}-${dos(p.day)}`;
    if (p.month !== mes) c.dataset.fueraDelMes = "";
    if (fechas.isSameDay(dia, hoy)) c.dataset.hoy = "";
    const fila = el("div", "sfcal-mes__fila-numero");
    fila.append(el("span", "sfcal-mes__numero", fechas.dayNum(dia)));
    c.append(fila);

    const { eventos, tareas, desborde } = contenidoDeCelda(app.tienda.events(dia), app.ranuras.tareasDelDia(dia), dia, fechas);
    for (const e of eventos) c.append(pildora(e, oscuro));
    for (const t of tareas) c.append(tarea(t));
    if (desborde > 0) {
      const mas = el("button", "sfcal-mes__mas", `+${desborde} más`);
      mas.type = "button";
      mas.dataset.testid = "mes-mas";
      mas.addEventListener("click", () => irAlDia(dia));
      mas.addEventListener("dblclick", (ev) => ev.stopPropagation());
      c.append(mas);
    }
    c.addEventListener("dblclick", () => irAlDia(dia));
    return c;
  };

  const pintar = () => {
    const dias = fechas.monthGrid(app.estado.focusDate);
    const mes = fechas.componentes(app.estado.focusDate).month;
    const hoy = ahora();
    const oscuro = app.preferencias.actual.dark;
    rejilla.replaceChildren(...dias.map((d) => celda(d, mes, hoy, oscuro)));
  };

  const quitar = [
    app.estado.suscribir((c) => c.campos.has("focusDate") && pintar()),
    app.tienda.suscribir(pintar),
    app.ranuras.suscribirTareas(pintar),
    app.preferencias.suscribir((claves) => claves.has("dark") && pintar()),
  ];
  pintar();
  return () => {
    quitar.forEach((f) => f());
    raiz.remove();
  };
}

export function activarVistaMes(app: App): void {
  app.vistas.registrar({ ...infoModo("month"), montar: montarVistaMes });
}
