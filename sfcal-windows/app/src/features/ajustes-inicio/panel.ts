import { esMac } from "../app";
import { NOMBRE_APP } from "../marca";
import type { ControlBorrarAgentes } from "./borrar-agentes";
import type { ControlInicio } from "./control";

const NS = "http://www.w3.org/2000/svg";

function el<K extends keyof HTMLElementTagNameMap>(tag: K, clase: string, hijos: (Node | string)[] = []): HTMLElementTagNameMap[K] {
  const e = document.createElement(tag);
  e.className = clase;
  e.append(...hijos);
  return e;
}

function iconoEngranaje(): SVGSVGElement {
  const s = document.createElementNS(NS, "svg");
  for (const [k, v] of Object.entries({ width: 15, height: 15, viewBox: "0 0 24 24", fill: "none", stroke: "currentColor", "stroke-width": 2, "stroke-linecap": "round", "stroke-linejoin": "round", "aria-hidden": "true" })) {
    s.setAttribute(k, String(v));
  }
  const c = document.createElementNS(NS, "circle");
  for (const [k, v] of Object.entries({ cx: 12, cy: 12, r: 3 })) c.setAttribute(k, String(v));
  const p = document.createElementNS(NS, "path");
  p.setAttribute("d", "M12 2v3M12 19v3M2 12h3M19 12h3M4.9 4.9l2.1 2.1M17 17l2.1 2.1M4.9 19.1L7 17M17 7l2.1-2.1");
  s.append(c, p);
  return s;
}

export const notaCierre = (mac: boolean): string =>
  mac
    ? `El botón rojo solo esconde la ventana: ${NOMBRE_APP} sigue abierta. Con ⌘Q, o con "Salir del todo", se cierra de verdad.`
    : `La X de la ventana manda ${NOMBRE_APP} a la bandeja, junto al reloj, y sigue sincronizando. Con "Salir del todo" se cierra de verdad.`;

export interface Panel {
  abierto(): boolean;
  abrir(): void;
  cerrar(): void;
  quitar(): void;
}

function filaBorrarAgentes(c: ControlBorrarAgentes): { fila: HTMLElement; error: HTMLElement; quitar: () => void } {
  const interruptor = el("button", "sfcal-ai__interruptor", [el("span", "sfcal-ai__pista", [el("span", "sfcal-ai__bola")])]);
  interruptor.type = "button";
  interruptor.setAttribute("role", "switch");
  interruptor.setAttribute("aria-label", "Permitir que los agentes borren");
  interruptor.dataset.testid = "ajustes-agentes-borrar";
  interruptor.dataset.disponible = "true";
  const ayuda = el("div", "sfcal-ai__ayuda", [
    "Los agentes conectados por MCP pueden leer, crear y cambiar. Encendido, también pueden borrar eventos y tareas, siempre en dos pasos y mostrándote antes qué se borra.",
  ]);
  const error = el("div", "sfcal-ai__error");
  error.dataset.testid = "ajustes-agentes-borrar-error";
  error.setAttribute("role", "alert");
  const fila = el("div", "sfcal-ai__fila", [el("div", "sfcal-ai__texto", [el("div", "sfcal-ai__etiqueta", ["Permitir que los agentes borren"]), ayuda]), interruptor]);
  const pintar = () => {
    interruptor.setAttribute("aria-checked", String(c.activo));
    interruptor.disabled = c.ocupado;
    error.textContent = c.error ?? "";
    error.hidden = !c.error;
  };
  interruptor.addEventListener("click", () => void c.alternar());
  const baja = c.suscribir(pintar);
  pintar();
  return { fila, error, quitar: baja };
}

export function montarPanel(region: HTMLElement, ranura: HTMLElement, control: ControlInicio, borrar?: ControlBorrarAgentes): Panel {
  const interruptor = el("button", "sfcal-ai__interruptor", [el("span", "sfcal-ai__pista", [el("span", "sfcal-ai__bola")])]);
  interruptor.type = "button";
  interruptor.setAttribute("role", "switch");
  interruptor.setAttribute("aria-label", "Abrir al iniciar sesión");
  interruptor.dataset.testid = "ajustes-inicio-interruptor";
  const etiqueta = el("div", "sfcal-ai__etiqueta", ["Abrir al iniciar sesión"]);
  const ayuda = el("div", "sfcal-ai__ayuda");
  ayuda.dataset.testid = "ajustes-inicio-ayuda";
  const error = el("div", "sfcal-ai__error");
  error.dataset.testid = "ajustes-inicio-error";
  error.setAttribute("role", "alert");
  const fila = el("div", "sfcal-ai__fila", [el("div", "sfcal-ai__texto", [etiqueta, ayuda]), interruptor]);

  const salir = el("button", "sfcal-ai__salir", ["Salir del todo"]);
  salir.type = "button";
  salir.dataset.testid = "ajustes-inicio-salir";
  const cerrarBoton = el("button", "sfcal-ai__cerrar", ["Cerrar"]);
  cerrarBoton.type = "button";
  cerrarBoton.dataset.testid = "ajustes-inicio-cerrar";

  const nota = el("p", "sfcal-ai__nota", [notaCierre(esMac())]);
  const agentes = borrar ? filaBorrarAgentes(borrar) : null;
  const tarjeta = el("div", "sfcal-ai__tarjeta", [
    el("div", "sfcal-ai__cab", [el("span", "sfcal-ai__titulo", [`Ajustes de ${NOMBRE_APP}`]), cerrarBoton]),
    fila,
    error,
    ...(agentes ? [agentes.fila, agentes.error] : []),
    el("div", "sfcal-ai__separador"),
    nota,
    el("div", "sfcal-ai__pie", [salir]),
  ]);
  tarjeta.dataset.testid = "ajustes-inicio-tarjeta";
  tarjeta.setAttribute("role", "dialog");
  tarjeta.setAttribute("aria-modal", "true");
  tarjeta.setAttribute("aria-label", `Ajustes de ${NOMBRE_APP}`);
  const capa = el("div", "sfcal-ai__capa", [tarjeta]);
  capa.dataset.testid = "ajustes-inicio";
  capa.dataset.visible = "false";

  const boton = el("button", "sfcal-ai__boton", [iconoEngranaje()]);
  boton.type = "button";
  boton.dataset.testid = "ajustes-inicio-boton";
  boton.title = `Ajustes y salir de ${NOMBRE_APP}`;
  boton.setAttribute("aria-label", `Ajustes de ${NOMBRE_APP}`);
  boton.setAttribute("aria-expanded", "false");

  const pintar = () => {
    const { disponible, activo } = control.info;
    interruptor.setAttribute("aria-checked", String(activo));
    interruptor.disabled = !disponible || control.ocupado;
    interruptor.dataset.disponible = String(disponible);
    ayuda.textContent = disponible
      ? `${NOMBRE_APP} se abre sola cuando inicias sesión en el equipo. Puedes cambiarlo cuando quieras.`
      : `Disponible en la versión instalada de ${NOMBRE_APP}. Esta copia no se abre sola.`;
    error.textContent = control.error ?? "";
    error.hidden = !control.error;
  };
  const bajaControl = control.suscribir(pintar);
  pintar();

  let abierto = false;
  let foco: Element | null = null;

  const alTecla = (ev: KeyboardEvent) => {
    if (ev.key === "Escape") {
      ev.preventDefault();
      ev.stopPropagation();
      cerrar();
      return;
    }
    ev.stopPropagation();
  };

  function abrir(): void {
    if (abierto) return;
    abierto = true;
    foco = document.activeElement;
    capa.dataset.visible = "true";
    boton.setAttribute("aria-expanded", "true");
    window.addEventListener("keydown", alTecla, true);
    void control.cargar();
    void borrar?.cargar();
    cerrarBoton.focus({ preventScroll: true });
  }
  function cerrar(): void {
    if (!abierto) return;
    abierto = false;
    capa.dataset.visible = "false";
    boton.setAttribute("aria-expanded", "false");
    window.removeEventListener("keydown", alTecla, true);
    void control.marcarVisto();
    if (foco instanceof HTMLElement && foco.isConnected && foco !== document.body) foco.focus({ preventScroll: true });
    else if (document.activeElement instanceof HTMLElement) document.activeElement.blur();
    foco = null;
  }

  boton.addEventListener("click", () => (abierto ? cerrar() : abrir()));
  cerrarBoton.addEventListener("click", cerrar);
  interruptor.addEventListener("click", () => void control.alternar());
  salir.addEventListener("click", () => void control.salir());
  capa.addEventListener("click", (ev) => {
    if (ev.target === capa) cerrar();
  });
  ranura.append(boton);
  region.append(capa);

  return {
    abierto: () => abierto,
    abrir,
    cerrar,
    quitar: () => {
      cerrar();
      bajaControl();
      agentes?.quitar();
      boton.remove();
      capa.remove();
    },
  };
}
