import { ahora, medirBarra, type App } from "../app";
import type { TodoTask } from "../modelo";
import { todoistDe } from "../todoist";
import { crearBotonCompletar, type BotonCompletar } from "./completar";
import { cubosDeTareas, etiquetaFecha, nombreProyecto, type Cubo } from "./cubos";
import { crearDetalle, type Detalle } from "./detalle";
import { el } from "./dom";
import { iconoCalendario } from "./iconos";

export function montarPanel(contenedor: HTMLElement, app: App): () => void {
  const f = app.fechas;
  const td = todoistDe(app);
  const raiz = el("section", "sftp-raiz");
  raiz.dataset.vista = "tasks";
  const panelLista = el("div", "sftp-lista-pane");
  const lista = el("div", "sftp-lista");
  panelLista.append(lista);
  raiz.append(panelLista);
  contenedor.append(raiz);

  let seleccionada: string | null = null;
  let separador: HTMLElement | null = null;
  let detalle: Detalle | null = null;
  let firma = "";
  const botones = new Map<string, BotonCompletar>();

  const tareas = (): readonly TodoTask[] => td?.allTasks ?? [];
  const enLista = (id: string) => tareas().find((t) => t.id === id) ?? null;

  const filaTarea = (t: TodoTask, vencida: boolean, hoy: Date): HTMLElement => {
    const fila = el("div", "sftp-fila");
    fila.setAttribute("role", "button");
    fila.tabIndex = 0;
    fila.dataset.testid = "tp-fila";
    fila.dataset.id = t.id;
    if (t.pendingDone) fila.dataset.hecha = "";
    const completar = crearBotonCompletar(td, t, 13);
    botones.set(t.id, completar);

    const col = el("div", "sftp-col");
    const titulo = el("div", "sftp-titulo", t.content);
    col.append(titulo);
    if (t.description !== "") col.append(el("div", "sftp-desc", t.description));
    const meta = el("div", "sftp-meta");
    const fecha = etiquetaFecha(f, t, vencida, hoy);
    if (fecha !== null && t.due) {
      const item = el("span", "sftp-fecha");
      item.dataset.tono = vencida ? "bad" : f.isSameDay(t.due, hoy) ? "ok" : "sec";
      item.append(iconoCalendario(), el("span", "sftp-fecha-texto", fecha));
      meta.append(item);
    }
    if (t.hasTime && t.durationMin !== undefined) meta.append(el("span", "sftp-dur", `${t.durationMin}m`));
    for (const l of t.labels) meta.append(el("span", "sftp-chip", `@${l}`));
    col.append(meta);

    fila.append(completar.el, col, el("div", "sftp-espacio"), el("div", "sftp-proyecto", nombreProyecto(td?.projects ?? [], t)));
    const alternar = () => seleccionar(seleccionada === t.id ? null : t.id);
    fila.addEventListener("click", alternar);
    fila.addEventListener("keydown", (ev) => {
      if (ev.target !== fila || (ev.key !== "Enter" && ev.key !== " ")) return;
      ev.preventDefault();
      alternar();
    });
    return fila;
  };

  const cabecera = (c: Cubo): HTMLElement => {
    const h = el("div", "sftp-cab");
    h.dataset.testid = "tp-cubo";
    h.dataset.cubo = c.id;
    if (c.esVencidas) h.dataset.vencidas = "";
    h.append(el("span", "sftp-cab-titulo", c.titulo), el("span", "sftp-cab-n", String(c.tasks.length)), el("span", "sftp-cab-linea"));
    return h;
  };

  const vacio = (): HTMLElement => {
    const v = el("div", "sftp-vacio");
    v.dataset.testid = "tp-vacio";
    v.append(el("div", "sftp-vacio-emoji", "🔥"), el("div", "sftp-vacio-texto", "Cero pendientes. El monje está limpio."));
    return v;
  };

  const marcarSeleccion = () => {
    for (const fila of lista.querySelectorAll<HTMLElement>(".sftp-fila")) {
      if (fila.dataset.id === seleccionada) fila.dataset.sel = "";
      else delete fila.dataset.sel;
    }
  };

  const pintarLista = () => {
    const hoy = ahora();
    const cubos = cubosDeTareas(f, tareas(), hoy);
    botones.clear();
    const hijos: HTMLElement[] = [];
    if (cubos.length === 0) hijos.push(vacio());
    for (const c of cubos) {
      hijos.push(cabecera(c));
      for (const t of c.tasks) hijos.push(filaTarea(t, c.esVencidas, hoy));
    }
    hijos.push(el("div", "sftp-final"));
    lista.replaceChildren(...hijos);
    marcarSeleccion();
  };

  const firmaDe = (): string => {
    const hoy = ahora();
    const cubos = cubosDeTareas(f, tareas(), hoy);
    return JSON.stringify([
      f.startOfDay(hoy).getTime(),
      cubos.map((c) => [c.id, c.tasks.map((t) => [t.id, t.content, t.description, t.labels, t.projectId, t.due?.getTime(), t.hasTime, t.priority, t.durationMin, t.pendingDone])]),
      (td?.projects ?? []).map((p) => [p.id, p.name]),
    ]);
  };

  const quitarDetalle = () => {
    detalle?.quitar();
    detalle = null;
    separador?.remove();
    separador = null;
  };

  function seleccionar(id: string | null): void {
    quitarDetalle();
    seleccionada = id;
    marcarSeleccion();
    const t = id === null ? null : enLista(id);
    if (!t) { seleccionada = null; marcarSeleccion(); return; }
    separador = el("div", "sftp-separador");
    detalle = crearDetalle(app, td, t, () => seleccionar(null));
    raiz.append(separador, detalle.el);
    detalle.listo();
  }

  const alCambiar = () => {
    if (seleccionada !== null && !enLista(seleccionada)) {
      quitarDetalle();
      seleccionada = null;
    }
    const nueva = firmaDe();
    if (nueva !== firma) {
      firma = nueva;
      pintarLista();
    } else {
      for (const t of tareas()) botones.get(t.id)?.poner(t);
    }
    const sel = seleccionada === null ? null : enLista(seleccionada);
    if (sel) detalle?.actualizar(sel);
  };

  const quitar = [medirBarra(panelLista), ...(td ? [td.suscribir(alCambiar)] : [])];
  firma = firmaDe();
  pintarLista();
  return () => {
    quitar.forEach((q) => q());
    quitarDetalle();
    raiz.remove();
  };
}
