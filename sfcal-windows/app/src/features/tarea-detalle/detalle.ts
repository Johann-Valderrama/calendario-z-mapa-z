import type { App } from "../app";
import { ahora } from "../app";
import type { TodoTask } from "../modelo";
import type { EstadoTodoist } from "../todoist";
import { crearCampoFecha, crearCampoHora, crearMenu, iconoBandera, iconoTemporizador, type Menu } from "../selectores";
import { boton, casilla, el } from "./campos";
import { colorPrioridad } from "./composer";
import { iconoCirculo, iconoCirculoHecho } from "./iconos";
import { armarCambios, cargarDetalle, DURACIONES, prioridadApi, type DatosDetalle } from "./logica";

export interface OpcionesDetalle {
  app: App;
  td: EstadoTodoist;
  tarea: TodoTask;
  portal: HTMLElement;
  cerrar(): void;
  alCambiarTamano(): void;
}

export interface DetalleMontado {
  raiz: HTMLElement;
  guardar(): void;
  enfocar(): void;
  limpiar(): void;
}

export function montarDetalle(o: OpcionesDetalle): DetalleMontado {
  const { app, td, tarea, portal } = o;
  const fechas = app.fechas;
  const d: DatosDetalle = cargarDetalle(tarea, ahora());

  const raiz = el("div", "td");
  raiz.dataset.testid = "tarea-detalle";
  raiz.dataset.tareaDetalle = "";
  raiz.dataset.tarea = tarea.id;
  raiz.setAttribute("role", "dialog");
  raiz.setAttribute("aria-label", "Detalle de tarea");
  raiz.addEventListener("keydown", (ev) => {
    if (ev.key === "Enter" || ev.key === "Escape" || ev.ctrlKey || ev.metaKey || ev.altKey) return;
    ev.stopPropagation();
  });

  const menus: Menu[] = [];

  const completar = boton("td-completar", "td-completar", "");
  completar.title = "Completar en Todoist";
  completar.setAttribute("aria-label", "Completar en Todoist");
  completar.style.color = colorPrioridad(tarea.priority);
  completar.append(iconoCirculo(12.5), iconoCirculoHecho(12.5));
  completar.addEventListener("click", () => {
    app.ranuras.interactuar("completar-tarea", { tarea });
  });
  const titulo = el("textarea", "td-titulo");
  titulo.dataset.testid = "td-titulo";
  titulo.placeholder = "Tarea";
  titulo.setAttribute("aria-label", "Tarea");
  titulo.rows = 1;
  titulo.spellcheck = false;
  titulo.value = d.content;
  const ajustarAlto = () => {
    titulo.style.height = "auto";
    titulo.style.height = `${titulo.scrollHeight}px`;
    o.alCambiarTamano();
  };
  titulo.addEventListener("input", () => {
    d.content = titulo.value;
    ajustarAlto();
  });
  const fila1 = el("div", "td-fila1");
  fila1.append(completar, titulo);

  const fecha = crearCampoFecha({ fechas, testid: "td-fecha", aria: "Fecha", leer: () => d.dia, escribir: (n) => (d.dia = n) });
  const hora = crearCampoHora({ fechas, testid: "td-hora", aria: "Hora", leer: () => d.hora, escribir: (n) => (d.hora = n) });
  const conHora = casilla("td-casilla", "td-con-hora", "hora", d.conHora, (v) => {
    d.conHora = v;
    pintarHora();
  });
  const menuDuracion = crearMenu({
    testid: "td-duracion", claseBoton: "td-menu td-menu-duracion", etiquetaAria: "Duración", portal,
    opciones: () => DURACIONES.map((m) => ({ id: String(m), etiqueta: `${m} min` })),
    actual: () => String(d.duracion),
    alElegir: (id) => (d.duracion = Number(id)),
    pintarBoton: (b) => {
      const ic = el("span", "td-temporizador");
      ic.append(iconoTemporizador());
      b.replaceChildren(ic, el("span", "td-menu-dur", `${d.duracion}m`));
    },
  });
  const menuPrioridad = crearMenu({
    testid: "td-prioridad", claseBoton: "td-menu td-menu-prioridad", etiquetaAria: "Prioridad", portal,
    opciones: () => [1, 2, 3, 4].map((p) => ({ id: String(p), etiqueta: `Prioridad ${p}` })),
    actual: () => String(d.prioridadUI),
    alElegir: (id) => (d.prioridadUI = Number(id)),
    pintarBoton: (b) => {
      const bandera = el("span", "td-bandera");
      bandera.style.color = colorPrioridad(prioridadApi(d.prioridadUI));
      bandera.append(iconoBandera(d.prioridadUI !== 4));
      b.replaceChildren(bandera, el("span", "td-menu-prio", `P${d.prioridadUI}`));
    },
  });
  menus.push(menuDuracion, menuPrioridad);
  const fila2 = el("div", "td-fila2");
  fila2.append(fecha.raiz, conHora.raiz, hora.raiz, menuDuracion.boton, menuPrioridad.boton);
  const pintarHora = () => {
    hora.raiz.hidden = !d.conHora;
    menuDuracion.boton.hidden = !d.conHora;
    o.alCambiarTamano();
  };

  const eliminar = boton("td-eliminar", "td-eliminar", "Eliminar");
  eliminar.addEventListener("click", () => {
    void td.deleteTask(vigente());
    o.cerrar();
  });
  const nota = el("span", "td-nota", "· Todoist manda");
  const cerrar = boton("td-cerrar", "td-cerrar", "Cerrar");
  cerrar.addEventListener("click", () => o.cerrar());
  const aceptar = boton("td-guardar", "td-guardar", "Guardar");
  aceptar.addEventListener("click", () => guardar());
  const fila3 = el("div", "td-fila3");
  fila3.append(eliminar, nota, el("span", "td-relleno"), cerrar, aceptar);

  raiz.append(fila1, fila2, fila3);

  function vigente(): TodoTask {
    return td.tasks.find((t) => t.id === tarea.id) ?? td.allTasks.find((t) => t.id === tarea.id) ?? tarea;
  }

  function guardar(): void {
    const actual = vigente();
    void td.updateTask(actual, armarCambios(fechas, actual, d));
    o.cerrar();
  }

  pintarHora();
  return {
    raiz,
    guardar,
    enfocar: () => {
      ajustarAlto();
      titulo.focus();
      titulo.setSelectionRange(titulo.value.length, titulo.value.length);
    },
    limpiar: () => menus.forEach((m) => m.cerrar()),
  };
}
