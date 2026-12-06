import type { App } from "../app";
import type { TodoTask } from "../modelo";
import { bordePunteado, iconoCirculo, iconoCirculoHecho } from "./iconos";

function el<K extends keyof HTMLElementTagNameMap>(tag: K, clase: string, hijos: (Node | string)[] = []): HTMLElementTagNameMap[K] {
  const e = document.createElement(tag);
  e.className = clase;
  e.append(...hijos);
  return e;
}

const varPrioridad = (api: number) => `var(--sf-prio-${api === 4 || api === 3 || api === 2 ? api : 1})`;

function botonCompletar(app: App, t: TodoTask, tam: string): HTMLButtonElement {
  const b = el("button", "sftv-check", [iconoCirculo(), iconoCirculoHecho()]);
  b.type = "button";
  b.title = "Completar en Todoist";
  b.setAttribute("aria-label", "Completar en Todoist");
  b.dataset.testid = "tarea-completar";
  b.style.fontSize = tam;
  b.style.color = varPrioridad(t.priority);
  if (t.pendingDone) b.dataset.hecha = "";
  b.addEventListener("click", (ev) => {
    ev.stopPropagation();
    app.ranuras.interactuar("completar-tarea", { tarea: t });
  });
  return b;
}

function marcar(e: HTMLElement, t: TodoTask): void {
  e.dataset.tarea = t.id;
  if (t.pendingDone) e.dataset.hecha = "";
  else delete e.dataset.hecha;
}

export function pintarBloque(app: App, e: HTMLElement, t: TodoTask, info: { alto: number; ancho: number; fontScale: number }): void {
  e.classList.add("sftv-tarea", "sftv-bloque");
  e.dataset.testid = "tarea-bloque";
  marcar(e, t);
  e.style.setProperty("--sftv-fs", `var(--rj-fs, ${info.fontScale})`);
  const hijos: (Node | string)[] = [
    bordePunteado(),
    botonCompletar(app, t, "calc(10.5px * var(--sftv-fs))"),
    el("span", "sftv-titulo", [t.content]),
    el("span", "sftv-espacio"),
  ];
  if (t.due && info.alto > 20) {
    const [hh, mm] = app.fechas.timeShort(t.due).split(":");
    hijos.push(el("span", "sftv-hora", [`${hh}:`, document.createElement("wbr"), mm ?? ""]));
  }
  e.replaceChildren(...hijos);
  e.setAttribute("role", "button");
  e.setAttribute("aria-label", t.content);
  e.addEventListener("click", () => app.ranuras.interactuar("abrir-tarea", { tarea: t, ancla: e, flecha: "derecha" }));
}

export function pintarPastilla(app: App, caja: HTMLElement, t: TodoTask, info: { compacta: boolean }): void {
  caja.classList.add("sftv-pastilla-caja");
  const p = el("div", `sftv-tarea sftv-pastilla${info.compacta ? " sftv-compacta" : ""}`, [
    bordePunteado(),
    botonCompletar(app, t, info.compacta ? "8px" : "9.5px"),
    el("span", "sftv-titulo", [t.content]),
    el("span", "sftv-espacio"),
  ]);
  p.dataset.testid = "tarea-pastilla";
  marcar(p, t);
  p.setAttribute("role", "button");
  p.setAttribute("aria-label", t.content);
  p.addEventListener("click", () => app.ranuras.interactuar("abrir-tarea", { tarea: t, ancla: p, flecha: "abajo" }));
  caja.replaceChildren(p);
}
