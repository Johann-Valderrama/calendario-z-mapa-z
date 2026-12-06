import type { App, DraftEvent } from "../app";
import type { CalEvent } from "../modelo";
import { colorDeHex } from "../tema";
import { crearCampoFecha, crearCampoHora, crearMenu, iconoPunto, iconoSelector, unirFechaHora, type Menu } from "../selectores";
import { iconoInvitados, iconoLugar, iconoRepetir } from "./iconos";
import {
  acotarFin, armarCreacion, armarEdicion, opcionesDeCalendario, RECURRENCIAS, recurrencia, resumenDelPie, type DatosFormulario,
  type IdRecurrencia,
} from "./logica";

export type ModoEditor = { tipo: "borrador"; draft: DraftEvent } | { tipo: "edicion"; evento: CalEvent };

export interface OpcionesFormulario {
  app: App;
  modo: ModoEditor;
  portal: HTMLElement;
  cerrar(): void;
}

export interface EditorMontado {
  raiz: HTMLElement;
  guardar(): void;
  enfocar(): void;
  limpiar(): void;
}

const COLOR_SIN_CALENDARIO = "#8C27F1";

function el<K extends keyof HTMLElementTagNameMap>(tag: K, clase = "", texto?: string): HTMLElementTagNameMap[K] {
  const e = document.createElement(tag);
  if (clase) e.className = clase;
  if (texto !== undefined) e.textContent = texto;
  return e;
}

function boton(clase: string, testid: string, texto: string): HTMLButtonElement {
  const b = el("button", clase, texto);
  b.type = "button";
  b.dataset.testid = testid;
  return b;
}

function campoTexto(clase: string, testid: string, marcador: string): HTMLInputElement {
  const i = el("input", clase);
  i.type = "text";
  i.dataset.testid = testid;
  i.placeholder = marcador;
  i.setAttribute("aria-label", marcador);
  i.spellcheck = false;
  i.autocomplete = "off";
  return i;
}

export function montarFormulario(o: OpcionesFormulario): EditorMontado {
  const { app, modo, portal } = o;
  const fechas = app.fechas;
  const esBorrador = modo.tipo === "borrador";
  const evento = modo.tipo === "edicion" ? modo.evento : null;

  const d: DatosFormulario = modo.tipo === "borrador"
    ? {
        title: modo.draft.title, descripcion: "", lugar: "", invitados: "", recurrencia: "nunca", allDay: modo.draft.isAllDay,
        start: modo.draft.start, end: modo.draft.end, calendarId: modo.draft.calendarId,
      }
    : {
        title: modo.evento.summary, descripcion: modo.evento.notes ?? "", lugar: modo.evento.location ?? "", invitados: "",
        recurrencia: "nunca", allDay: modo.evento.isAllDay, start: modo.evento.start, end: modo.evento.end, calendarId: modo.evento.calendarId,
      };

  const raiz = el("div", "ed");
  raiz.dataset.testid = "editor";
  raiz.dataset.modo = esBorrador ? "borrador" : "edicion";
  raiz.dataset.editor = "";
  raiz.setAttribute("role", "dialog");
  raiz.setAttribute("aria-label", esBorrador ? "Nuevo evento" : "Editar evento");

  raiz.addEventListener("keydown", (ev) => {
    if (ev.key === "Enter" || ev.key === "Escape" || ev.ctrlKey || ev.metaKey || ev.altKey) return;
    ev.stopPropagation();
  });

  const titulo = campoTexto("ed-titulo", "ed-titulo", "Agregar título");
  titulo.value = d.title;
  titulo.addEventListener("input", () => (d.title = titulo.value));
  const desc = el("textarea", "ed-descripcion");
  desc.dataset.testid = "ed-descripcion";
  desc.placeholder = "Descripción (opcional)";
  desc.setAttribute("aria-label", "Descripción (opcional)");
  desc.rows = 1;
  desc.spellcheck = false;
  desc.value = d.descripcion;
  const ajustarAlto = () => {
    desc.style.height = "auto";
    desc.style.height = `${desc.scrollHeight}px`;
  };
  desc.addEventListener("input", () => {
    d.descripcion = desc.value;
    ajustarAlto();
  });
  const bloqueTitulo = el("div", "ed-bloque-titulo");
  bloqueTitulo.append(titulo, desc);

  const lugar = campoTexto("ed-lugar", "ed-lugar", "Agregar lugar");
  lugar.value = d.lugar;
  lugar.addEventListener("input", () => (d.lugar = lugar.value));
  const filaLugar = el("div", "ed-fila-icono");
  const icLugar = el("span", "ed-icono");
  icLugar.append(iconoLugar());
  filaLugar.append(icLugar, lugar);

  const refrescadores: (() => void)[] = [];
  const refrescarCampos = () => refrescadores.forEach((f) => f());

  const campoFecha = (testid: string, aria: string, leer: () => Date, escribir: (n: Date) => void, minimo?: () => Date): HTMLElement => {
    const c = crearCampoFecha({ fechas, testid, aria, leer, escribir, minimo, alCambiar: refrescarCampos });
    refrescadores.push(c.refrescar);
    return c.raiz;
  };

  const campoFechaHora = (testid: string, aria: string, leer: () => Date, escribir: (n: Date) => void, minimo?: () => Date): HTMLElement => {
    const fecha = crearCampoFecha({ fechas, testid: `${testid}-fecha`, aria: `${aria} (fecha)`, leer, escribir, minimo, alCambiar: refrescarCampos, escalonador: false });
    const hora = crearCampoHora({ fechas, testid: `${testid}-hora`, aria: `${aria} (hora)`, leer, escribir, alCambiar: refrescarCampos, escalonador: false });
    const c = unirFechaHora(testid, aria, fecha, hora);
    refrescadores.push(c.refrescar);
    return c.raiz;
  };

  const fila = (rotulo: string, ...contenido: HTMLElement[]) => {
    const f = el("div", "ed-fila");
    f.append(el("span", "ed-rotulo", rotulo), ...contenido);
    return f;
  };

  const bloqueFechas = el("div", "ed-fechas");
  const pintarFechas = () => {
    refrescadores.length = 0;
    const filas: HTMLElement[] = [];
    if (d.allDay) {
      filas.push(fila("Día", campoFecha("ed-dia", "Día", () => d.start, (n) => (d.start = n))));
    } else {
      filas.push(
        fila("Empieza", campoFechaHora("ed-inicio", "Empieza", () => d.start, (n) => (d.start = n))),
        fila("Termina", campoFechaHora("ed-fin", "Termina", () => d.end, (n) => (d.end = acotarFin(d.start, n)), () => d.start)),
      );
    }
    bloqueFechas.replaceChildren(...filas);
    if (esBorrador) {
      const marca = el("label", "ed-casilla");
      const cb = el("input");
      cb.type = "checkbox";
      cb.checked = d.allDay;
      cb.dataset.testid = "ed-todo-dia";
      cb.addEventListener("change", () => {
        d.allDay = cb.checked;
        pintarFechas();
        (bloqueFechas.querySelector(".ed-casilla input") as HTMLInputElement | null)?.focus();
      });
      marca.append(cb, el("span", "", "todo el día"));
      bloqueFechas.append(marca);
    }
    refrescarCampos();
  };

  const menus: Menu[] = [];
  const menuCalendario = crearMenu({
    testid: "ed-calendario", claseBoton: "ed-menu ed-menu-cal", etiquetaAria: "Calendario", portal,
    opciones: () => opcionesDeCalendario(app.tienda.calendars, evento).map((c) => ({ id: c.id, etiqueta: c.summary, icono: iconoPunto })),
    actual: () => d.calendarId,
    alElegir: (id) => {
      d.calendarId = id;
      pintarResumen();
    },
    pintarBoton: (b) => {
      const cal = app.tienda.calendar(d.calendarId);
      const punto = el("span", "ed-punto");
      punto.style.background = colorDeHex(cal?.bgColorHex ?? COLOR_SIN_CALENDARIO);
      const nombre = el("span", "ed-menu-texto", cal?.summary ?? "…");
      const chevron = el("span", "ed-chevron");
      chevron.append(iconoSelector());
      b.replaceChildren(punto, nombre, chevron);
    },
  });
  menus.push(menuCalendario);
  const filaCalendario = el("div", "ed-fila ed-fila-cal");
  filaCalendario.append(el("span", "ed-rotulo", "Calendario"), menuCalendario.boton, el("span", "ed-relleno"));
  if (esBorrador) {
    const menuRepeticion = crearMenu({
      testid: "ed-repeticion", claseBoton: "ed-menu ed-menu-rep", etiquetaAria: "Repetición", portal,
      opciones: () => RECURRENCIAS.map((r) => ({ id: r.id, etiqueta: r.etiqueta })),
      actual: () => d.recurrencia,
      alElegir: (id) => {
        d.recurrencia = id as IdRecurrencia;
        pintarResumen();
      },
      pintarBoton: (b) => {
        const icono = el("span", "ed-icono-rep");
        icono.dataset.activa = String(d.recurrencia !== "nunca");
        icono.append(iconoRepetir());
        b.replaceChildren(icono, el("span", "ed-menu-texto", recurrencia(d.recurrencia).etiqueta));
      },
    });
    menus.push(menuRepeticion);
    filaCalendario.append(menuRepeticion.boton);
  }

  const invitados = campoTexto("ed-invitados", "ed-invitados", "Invitados: correos separados por coma");
  invitados.addEventListener("input", () => {
    d.invitados = invitados.value;
    pintarResumen();
  });
  const filaInvitados = el("div", "ed-fila-icono");
  const icInvitados = el("span", "ed-icono");
  icInvitados.append(iconoInvitados());
  filaInvitados.append(icInvitados, invitados);

  const resumen = el("span", "ed-resumen");
  resumen.dataset.testid = "ed-resumen";
  function pintarResumen(): void {
    resumen.textContent = resumenDelPie(app.tienda.calendar(d.calendarId)?.summary ?? null, d.recurrencia, d.invitados);
    menus.forEach((m) => m.refrescar());
  }
  const acciones = el("div", "ed-acciones");
  if (evento) {
    const eliminar = boton("ed-eliminar", "ed-eliminar", "Eliminar");
    eliminar.addEventListener("click", () => {
      const actual = app.tienda.event(evento.id) ?? evento;
      void app.escrituras.borrarEvento(actual);
      o.cerrar();
    });
    acciones.append(eliminar);
    if (evento.recurringEventId !== undefined) {
      const nota = el("span", "ed-instancia", "· solo esta instancia");
      nota.dataset.testid = "ed-instancia";
      acciones.append(nota);
    }
  } else acciones.append(resumen);
  const cancelar = boton("ed-cancelar", "ed-cancelar", "Cancelar");
  cancelar.addEventListener("click", () => o.cerrar());
  const aceptar = boton("ed-aceptar", "ed-aceptar", esBorrador ? "Crear" : "Guardar");
  aceptar.addEventListener("click", () => guardar());
  acciones.append(el("span", "ed-relleno"), cancelar, aceptar);

  const divisor = () => {
    const x = el("div", "ed-divisor");
    x.setAttribute("role", "separator");
    return x;
  };
  raiz.append(bloqueTitulo, filaLugar, divisor(), bloqueFechas, filaCalendario);
  if (esBorrador) raiz.append(filaInvitados);
  raiz.append(divisor(), acciones);

  function guardar(): void {
    if (modo.tipo === "borrador") {
      void app.escrituras.crearEvento(armarCreacion(d));
    } else {
      const actual = app.tienda.event(modo.evento.id) ?? modo.evento;
      void app.escrituras.actualizarEvento(actual, armarEdicion(actual, d));
    }
    o.cerrar();
  }

  pintarFechas();
  pintarResumen();
  return {
    raiz,
    guardar,
    enfocar: () => {
      titulo.focus();
      titulo.setSelectionRange(titulo.value.length, titulo.value.length);
      ajustarAlto();
    },
    limpiar: () => {
      menus.forEach((m) => m.cerrar());
    },
  };
}
