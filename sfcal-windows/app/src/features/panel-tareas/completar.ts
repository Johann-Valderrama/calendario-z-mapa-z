import type { TodoTask } from "../modelo";
import type { EstadoTodoist } from "../todoist";
import { iconoCirculo, iconoCirculoHecho } from "./iconos";

export function varPrioridad(api: number): string {
  return `var(--sf-prio-${api === 4 || api === 3 || api === 2 ? api : 1})`;
}

export interface BotonCompletar {
  el: HTMLButtonElement;
  poner(t: TodoTask): void;
}

export function crearBotonCompletar(td: EstadoTodoist | null, t: TodoTask, tam: number): BotonCompletar {
  const b = document.createElement("button");
  b.type = "button";
  b.className = "sftp-check";
  b.title = "Completar en Todoist";
  b.setAttribute("aria-label", "Completar en Todoist");
  b.dataset.testid = "tp-completar";
  b.style.fontSize = `${tam}px`;
  const vacio = iconoCirculo();
  vacio.classList.add("sftp-c-vacio");
  const lleno = iconoCirculoHecho();
  lleno.classList.add("sftp-c-lleno");
  b.append(vacio, lleno);
  let actual = t;
  const poner = (n: TodoTask) => {
    actual = n;
    b.style.color = varPrioridad(n.priority);
    if (n.pendingDone) b.dataset.hecha = "";
    else delete b.dataset.hecha;
  };
  poner(t);
  b.addEventListener("click", (ev) => {
    ev.stopPropagation();
    void td?.completeTask(actual);
  });
  return { el: b, poner };
}
