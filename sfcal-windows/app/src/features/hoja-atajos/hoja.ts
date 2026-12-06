import { ajenaPulsada, plataforma, principalPulsada, textoCombo } from "../app";
import { columnasPara, textoDeTeclas, type FilaAtajo, type GrupoAtajos } from "./lista";

export const ayudaBoton = (): string => `Atajos de teclado (${textoCombo("Ctrl+/")})`;

function el<K extends keyof HTMLElementTagNameMap>(tag: K, clase: string, hijos: (Node | string)[] = []): HTMLElementTagNameMap[K] {
  const e = document.createElement(tag);
  e.className = clase;
  e.append(...hijos);
  return e;
}

function fila(f: FilaAtajo): HTMLElement {
  const teclas = el("div", "sfcal-ha__teclas");
  f.teclas.forEach((t, i) => {
    if (i > 0) teclas.append(el("span", "sfcal-ha__o", ["o"]));
    teclas.append(el("span", "sfcal-ha__combo", t.map((k) => el("kbd", "sfcal-ha__tecla", [k]))));
  });
  const e = el("div", "sfcal-ha__fila", [teclas, el("div", "sfcal-ha__texto", [f.texto])]);
  e.dataset.testid = "hoja-fila";
  e.dataset.teclas = textoDeTeclas(f, plataforma());
  e.dataset.ids = f.ids.join(" ");
  return e;
}

function grupo(g: GrupoAtajos): HTMLElement {
  const s = el("section", "sfcal-ha__grupo", [el("h3", "sfcal-ha__grupo-titulo", [g.titulo]), ...g.filas.map(fila)]);
  s.dataset.testid = "hoja-grupo";
  s.dataset.grupo = g.titulo;
  return s;
}

export interface Hoja {
  abierta(): boolean;
  alternar(): void;
  cerrar(): void;
  quitar(): void;
}

export function montarHoja(region: HTMLElement, ranura: HTMLElement): Hoja {
  const cerrarBoton = el("button", "sfcal-ha__cerrar", ["Cerrar"]);
  cerrarBoton.type = "button";
  cerrarBoton.dataset.testid = "hoja-atajos-cerrar";
  const tarjeta = el("div", "sfcal-ha__tarjeta", [
    el("div", "sfcal-ha__cab", [el("span", "sfcal-ha__titulo", ["Atajos de teclado"]), cerrarBoton]),
    el("div", "sfcal-ha__cuerpo", columnasPara(plataforma()).map((c) => el("div", "sfcal-ha__col", c.map(grupo)))),
  ]);
  tarjeta.dataset.testid = "hoja-atajos-tarjeta";
  tarjeta.setAttribute("role", "dialog");
  tarjeta.setAttribute("aria-modal", "true");
  tarjeta.setAttribute("aria-label", "Atajos de teclado");
  const capa = el("div", "sfcal-ha__capa", [tarjeta]);
  capa.dataset.testid = "hoja-atajos";
  capa.dataset.visible = "false";

  const boton = el("button", "sfcal-ha__boton", ["?"]);
  boton.type = "button";
  boton.dataset.testid = "hoja-atajos-boton";
  boton.title = ayudaBoton();
  boton.setAttribute("aria-label", "Atajos de teclado");
  boton.setAttribute("aria-expanded", "false");

  let abierta = false;
  let foco: Element | null = null;

  const alTecla = (ev: KeyboardEvent) => {
    if (ev.key === "Escape" || (ev.key === "/" && principalPulsada(ev) && !ev.altKey && !ajenaPulsada(ev))) {
      ev.preventDefault();
      ev.stopPropagation();
      cerrar();
      return;
    }
    ev.stopPropagation();
  };

  function abrir(): void {
    if (abierta) return;
    abierta = true;
    foco = document.activeElement;
    capa.dataset.visible = "true";
    boton.setAttribute("aria-expanded", "true");
    window.addEventListener("keydown", alTecla, true);
    cerrarBoton.focus({ preventScroll: true });
  }
  function cerrar(): void {
    if (!abierta) return;
    abierta = false;
    capa.dataset.visible = "false";
    boton.setAttribute("aria-expanded", "false");
    window.removeEventListener("keydown", alTecla, true);
    if (foco instanceof HTMLElement && foco.isConnected && foco !== document.body) foco.focus({ preventScroll: true });
    else if (document.activeElement instanceof HTMLElement) document.activeElement.blur();
    foco = null;
  }
  const alternar = () => (abierta ? cerrar() : abrir());

  boton.addEventListener("click", alternar);
  cerrarBoton.addEventListener("click", cerrar);
  capa.addEventListener("click", (ev) => {
    if (ev.target === capa) cerrar();
  });
  ranura.append(boton);
  region.append(capa);

  return {
    abierta: () => abierta,
    alternar,
    cerrar,
    quitar: () => {
      cerrar();
      boton.remove();
      capa.remove();
    },
  };
}
