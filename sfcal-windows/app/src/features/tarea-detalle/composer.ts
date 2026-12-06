import type { App, TaskDraft } from "../app";
import type { EstadoTodoist } from "../todoist";
import { crearCampoFecha, crearCampoHora, crearMenu, iconoBandera, iconoSelector, iconoTemporizador, type Menu } from "../selectores";
import { boton, casilla, el } from "./campos";
import { iconoCirculo, iconoEtiqueta } from "./iconos";
import {
  armarNuevaTarea, BANDEJA, DURACION_DEFECTO, DURACIONES, etiquetasVisibles, filasDe4, prioridadApi, recortar, resumenComposer,
  type DatosComposer,
} from "./logica";

export interface OpcionesComposer {
  app: App;
  td: EstadoTodoist;
  draft: TaskDraft;
  portal: HTMLElement;
  cerrar(): void;
}

export interface ComposerMontado {
  raiz: HTMLElement;
  intro(): boolean;
  crear(): void;
  enfocar(): void;
  limpiar(): void;
}

export const colorPrioridad = (api: number) => `var(--sf-prio-${api === 4 || api === 3 || api === 2 ? api : 1})`;

export function montarComposer(o: OpcionesComposer): ComposerMontado {
  const { app, td, portal } = o;
  const fechas = app.fechas;

  const d: DatosComposer = {
    content: o.draft.content, descripcion: "", projectId: null, prioridadUI: 4, etiquetas: new Set(),
    dia: o.draft.day, conHora: o.draft.withTime, hora: o.draft.time, duracion: DURACION_DEFECTO,
  };
  const elegidas = d.etiquetas as Set<string>;

  const raiz = el("div", "tc");
  raiz.dataset.testid = "composer-tarea";
  raiz.dataset.tareaComposer = "";
  raiz.setAttribute("role", "dialog");
  raiz.setAttribute("aria-label", "Nueva tarea");
  raiz.addEventListener("keydown", (ev) => {
    if (ev.key === "Enter" || ev.key === "Escape" || ev.ctrlKey || ev.metaKey || ev.altKey) return;
    ev.stopPropagation();
  });

  const menus: Menu[] = [];

  const icono = el("span", "tc-icono");
  icono.dataset.testid = "tc-icono";
  icono.append(iconoCirculo(13));
  const titulo = el("input", "tc-titulo");
  titulo.type = "text";
  titulo.dataset.testid = "tc-titulo";
  titulo.placeholder = "Nueva tarea…";
  titulo.setAttribute("aria-label", "Nueva tarea");
  titulo.spellcheck = false;
  titulo.autocomplete = "off";
  titulo.value = d.content;
  titulo.addEventListener("input", () => (d.content = titulo.value));
  const desc = el("textarea", "tc-descripcion");
  desc.dataset.testid = "tc-descripcion";
  desc.placeholder = "Descripción (opcional)";
  desc.setAttribute("aria-label", "Descripción (opcional)");
  desc.rows = 1;
  desc.spellcheck = false;
  const ajustarAlto = () => {
    desc.style.height = "auto";
    desc.style.height = `${desc.scrollHeight}px`;
  };
  desc.addEventListener("input", () => {
    d.descripcion = desc.value;
    ajustarAlto();
  });
  const bloqueTitulo = el("div", "tc-bloque-titulo");
  bloqueTitulo.append(titulo, desc);
  const fila1 = el("div", "tc-fila1");
  fila1.append(icono, bloqueTitulo);

  const nombreProyecto = () => td.projects.find((p) => p.id === d.projectId)?.name ?? BANDEJA;
  const menuProyecto = crearMenu({
    testid: "tc-proyecto", claseBoton: "tc-menu", etiquetaAria: "Proyecto", portal,
    opciones: () => [
      { id: "", etiqueta: BANDEJA, separador: true },
      ...td.projects.map((p) => ({ id: p.id, etiqueta: p.name })),
    ],
    actual: () => d.projectId ?? "",
    alElegir: (id) => {
      d.projectId = id === "" ? null : id;
      pintarResumen();
    },
    pintarBoton: (b) => {
      const texto = el("span", "tc-menu-texto tc-menu-proyecto", nombreProyecto());
      const chevron = el("span", "tc-chevron");
      chevron.append(iconoSelector());
      b.replaceChildren(texto, chevron);
    },
  });
  const menuPrioridad = crearMenu({
    testid: "tc-prioridad", claseBoton: "tc-menu", etiquetaAria: "Prioridad", portal,
    opciones: () => [1, 2, 3, 4].map((p) => ({ id: String(p), etiqueta: `Prioridad ${p}`, icono: () => iconoBandera(p !== 4) })),
    actual: () => String(d.prioridadUI),
    alElegir: (id) => {
      d.prioridadUI = Number(id);
      pintarPrioridad();
      pintarResumen();
    },
    pintarBoton: (b) => {
      const bandera = el("span", "tc-bandera");
      bandera.style.color = colorPrioridad(prioridadApi(d.prioridadUI));
      bandera.append(iconoBandera(d.prioridadUI !== 4));
      const chevron = el("span", "tc-chevron");
      chevron.append(iconoSelector());
      b.replaceChildren(bandera, el("span", "tc-menu-texto tc-menu-prio", `P${d.prioridadUI}`), chevron);
    },
  });
  menus.push(menuProyecto, menuPrioridad);
  const filaMenus = el("div", "tc-fila tc-fila-menus");
  filaMenus.append(menuProyecto.boton, menuPrioridad.boton);

  const fecha = crearCampoFecha({ fechas, testid: "tc-fecha", aria: "Fecha", leer: () => d.dia, escribir: (n) => (d.dia = n), alCambiar: pintarResumen });
  const hora = crearCampoHora({ fechas, testid: "tc-hora", aria: "Hora", leer: () => d.hora, escribir: (n) => (d.hora = n), alCambiar: pintarResumen });
  const conHora = casilla("tc-casilla", "tc-con-hora", "con hora", d.conHora, (v) => {
    d.conHora = v;
    pintarHora();
    pintarResumen();
  });
  const menuDuracion = crearMenu({
    testid: "tc-duracion", claseBoton: "tc-menu tc-menu-duracion", etiquetaAria: "Duración", portal,
    opciones: () => DURACIONES.map((m) => ({ id: String(m), etiqueta: `${m} min` })),
    actual: () => String(d.duracion),
    alElegir: (id) => {
      d.duracion = Number(id);
      pintarResumen();
    },
    pintarBoton: (b) => {
      const ic = el("span", "tc-temporizador");
      ic.append(iconoTemporizador());
      b.replaceChildren(ic, el("span", "tc-menu-texto tc-menu-dur", `${d.duracion}m`));
    },
  });
  menus.push(menuDuracion);
  const filaFecha = el("div", "tc-fila tc-fila-fecha");
  filaFecha.append(fecha.raiz, conHora.raiz, hora.raiz, menuDuracion.boton);
  const pintarHora = () => {
    hora.raiz.hidden = !d.conHora;
    menuDuracion.boton.hidden = !d.conHora;
  };

  const rotuloEtiquetas = el("div", "tc-etiquetas-rotulo", "ETIQUETAS");
  const chips = el("div", "tc-chips");
  const bloqueEtiquetas = el("div", "tc-etiquetas");
  bloqueEtiquetas.dataset.testid = "tc-etiquetas";
  bloqueEtiquetas.append(rotuloEtiquetas, chips);
  let firmaChips = "";
  const pintarEtiquetas = () => {
    const todas = etiquetasVisibles(td.labels, elegidas);
    bloqueEtiquetas.hidden = todas.length === 0;
    const firma = JSON.stringify([todas, [...elegidas].sort()]);
    if (firma === firmaChips) return;
    firmaChips = firma;
    chips.replaceChildren(
      ...filasDe4(todas).map((fila) => {
        const f = el("div", "tc-chips-fila");
        for (const etiqueta of fila) {
          const c = boton("tc-chip", "tc-chip", `@${etiqueta}`);
          c.dataset.etiqueta = etiqueta;
          const on = elegidas.has(etiqueta);
          c.dataset.activa = String(on);
          c.setAttribute("aria-pressed", String(on));
          c.addEventListener("click", () => {
            if (elegidas.has(etiqueta)) elegidas.delete(etiqueta);
            else elegidas.add(etiqueta);
            pintarEtiquetas();
            pintarResumen();
          });
          f.append(c);
        }
        return f;
      }),
    );
  };
  const nueva = el("input", "tc-nueva-etiqueta");
  nueva.type = "text";
  nueva.dataset.testid = "tc-nueva-etiqueta";
  nueva.placeholder = "nueva etiqueta + Enter";
  nueva.setAttribute("aria-label", "nueva etiqueta + Enter");
  nueva.spellcheck = false;
  nueva.autocomplete = "off";
  const filaNueva = el("div", "tc-fila-etiqueta");
  const icEtiqueta = el("span", "tc-icono-etiqueta");
  icEtiqueta.append(iconoEtiqueta());
  filaNueva.append(icEtiqueta, nueva);

  const resumen = el("span", "tc-resumen");
  resumen.dataset.testid = "tc-resumen";
  function pintarResumen(): void {
    resumen.textContent = resumenComposer(fechas, d, nombreProyecto());
  }
  const cancelar = boton("tc-cancelar", "tc-cancelar", "Cancelar");
  cancelar.addEventListener("click", () => o.cerrar());
  const crearBoton = boton("tc-crear", "tc-crear", "Crear");
  crearBoton.addEventListener("click", () => crear());
  const acciones = el("div", "tc-acciones");
  acciones.append(resumen, el("span", "tc-relleno"), cancelar, crearBoton);

  const divisor = () => {
    const x = el("div", "tc-divisor");
    x.setAttribute("role", "separator");
    return x;
  };
  raiz.append(fila1, divisor(), filaMenus, filaFecha, bloqueEtiquetas, filaNueva, divisor(), acciones);

  function pintarPrioridad(): void {
    icono.style.color = colorPrioridad(prioridadApi(d.prioridadUI));
  }

  function crear(): void {
    void td.createTask(armarNuevaTarea(fechas, d));
    o.cerrar();
  }

  function intro(): boolean {
    const activo = document.activeElement;
    if (activo === nueva) {
      const l = recortar(nueva.value);
      if (l !== "") elegidas.add(l);
      nueva.value = "";
      pintarEtiquetas();
      pintarResumen();
      return true;
    }
    if (activo instanceof HTMLTextAreaElement) return false;
    crear();
    return true;
  }

  const quitarTodoist = td.suscribir(() => {
    menuProyecto.refrescar();
    pintarEtiquetas();
    pintarResumen();
  });

  pintarPrioridad();
  pintarHora();
  pintarEtiquetas();
  pintarResumen();
  return {
    raiz,
    intro,
    crear,
    enfocar: () => {
      titulo.focus();
      titulo.setSelectionRange(titulo.value.length, titulo.value.length);
      ajustarAlto();
    },
    limpiar: () => {
      quitarTodoist();
      menus.forEach((m) => m.cerrar());
    },
  };
}
