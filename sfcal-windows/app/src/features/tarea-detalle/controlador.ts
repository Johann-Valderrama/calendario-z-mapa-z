import type { App, TaskDraft } from "../app";
import { nuevoTaskDraft } from "../app";
import { tarjetaBorrador } from "../cromo";
import type { TodoTask } from "../modelo";
import type { EstadoTodoist } from "../todoist";
import { montarComposer, type ComposerMontado } from "./composer";
import { montarDetalle, type DetalleMontado } from "./detalle";
import { colocarPopover, type Caja } from "./logica";
import { CARPETA_DATOS, rutaDeDatos } from "../marca";

const ANCHO_DETALLE = 380;
const MS_FUNDIDO = 160;
export function avisarSinTodoist(app: App): void {
  void rutaDeDatos("todoist.token", `~/.${CARPETA_DATOS}`).then((ruta) => app.tienda.showBanner(`Todoist no está configurado (${ruta})`));
}

interface Borrador {
  id: string;
  form: ComposerMontado;
  envoltura: HTMLElement;
}

interface Popover {
  id: string;
  ancla: HTMLElement;
  ultimaCaja: DOMRect;
  preferido: "derecha" | "abajo";
  el: HTMLElement;
  form: DetalleMontado;
  quitar: () => void;
}

const selector = (id: string) => `[data-tarea="${CSS.escape(id)}"]`;
const visible = (e: Element) => e.getClientRects().length > 0;
const ladoDe = (ancla: HTMLElement): "derecha" | "abajo" => (ancla.dataset.testid === "tarea-bloque" ? "derecha" : "abajo");

export function montarControlador(app: App, td: EstadoTodoist): () => void {
  const region = app.region("superposiciones");
  let borrador: Borrador | null = null;
  const saliendo = new Map<HTMLElement, ReturnType<typeof setTimeout>>();
  let popover: Popover | null = null;
  let pista: { id: string; caja: DOMRect } | null = null;
  let programado = false;

  const cerrarComposer = () => app.estado.poner({ taskDraft: null });

  const quitarSaliente = (envoltura: HTMLElement) => {
    const t = saliendo.get(envoltura);
    if (t !== undefined) clearTimeout(t);
    saliendo.delete(envoltura);
    envoltura.remove();
  };

  const ocultarBorrador = () => {
    if (!borrador) return;
    const { envoltura, form } = borrador;
    borrador = null;
    form.limpiar();
    if (envoltura.contains(document.activeElement)) (document.activeElement as HTMLElement).blur();
    envoltura.inert = true;
    envoltura.setAttribute("aria-hidden", "true");
    saliendo.set(envoltura, setTimeout(() => quitarSaliente(envoltura), MS_FUNDIDO));
  };

  const mostrarBorrador = (draft: TaskDraft) => {
    if (borrador?.id === draft.id) return;
    ocultarBorrador();
    for (const e of [...saliendo.keys()]) if ((e as HTMLElement).dataset.tareaBorrador !== undefined) quitarSaliente(e);
    const envoltura = document.createElement("div");
    envoltura.dataset.tareaBorrador = "";
    const form = montarComposer({ app, td, draft, portal: region, cerrar: cerrarComposer });
    envoltura.append(form.raiz);
    tarjetaBorrador(app).append(envoltura);
    borrador = { id: draft.id, form, envoltura };
    queueMicrotask(() => borrador?.form === form && form.enfocar());
  };

  const buscarAncla = (id: string, cerca: DOMRect | null): HTMLElement | null => {
    const todos = [...app.region("contenido").querySelectorAll<HTMLElement>(selector(id))].filter(visible);
    if (todos.length <= 1 || !cerca) return todos[0] ?? null;
    const cx = cerca.left + cerca.width / 2, cy = cerca.top + cerca.height / 2;
    const dist = (e: HTMLElement) => {
      const r = e.getBoundingClientRect();
      return Math.hypot(r.left + r.width / 2 - cx, r.top + r.height / 2 - cy);
    };
    return todos.reduce((a, b) => (dist(b) < dist(a) ? b : a));
  };

  const colocar = (p: Popover) => {
    const a = p.ancla.getBoundingClientRect();
    p.ultimaCaja = a;
    const capa = region.getBoundingClientRect();
    const caja: Caja = { left: a.left - capa.left, top: a.top - capa.top, width: a.width, height: a.height };
    const c = colocarPopover(caja, ANCHO_DETALLE, p.el.offsetHeight, capa.width, capa.height, p.preferido);
    p.el.style.left = `${Math.round(c.x)}px`;
    p.el.style.top = `${Math.round(c.y)}px`;
    p.el.style.setProperty("--td-flecha", `${Math.round(c.flecha)}px`);
    p.el.dataset.lado = c.lado;
  };

  const cerrarPopover = () => {
    if (!popover) return;
    const p = popover;
    popover = null;
    p.quitar();
    p.form.limpiar();
    if (p.el.contains(document.activeElement)) (document.activeElement as HTMLElement).blur();
    p.el.remove();
  };

  const abrirPopover = (tarea: TodoTask, ancla: HTMLElement) => {
    cerrarPopover();
    const el = document.createElement("div");
    el.className = "td-popover";
    el.dataset.testid = "tarea-popover";
    el.dataset.tareaId = tarea.id;
    el.style.visibility = "hidden";
    const flecha = document.createElement("div");
    flecha.className = "td-popover-flecha";
    const contenido = document.createElement("div");
    contenido.className = "td-popover-contenido";
    const form = montarDetalle({
      app, td, tarea, portal: region, cerrar: cerrarPopover,
      alCambiarTamano: () => popover && popover.form === form && colocar(popover),
    });
    contenido.append(form.raiz);
    el.append(flecha, contenido);
    region.append(el);
    const reposicionar = () => popover && colocar(popover);
    document.addEventListener("scroll", reposicionar, true);
    window.addEventListener("resize", reposicionar);
    const p: Popover = {
      id: tarea.id, ancla, ultimaCaja: ancla.getBoundingClientRect(), el, form, preferido: ladoDe(ancla),
      quitar: () => {
        document.removeEventListener("scroll", reposicionar, true);
        window.removeEventListener("resize", reposicionar);
      },
    };
    popover = p;
    colocar(p);
    el.style.visibility = "";
    form.enfocar();
  };

  const tareaViva = (id: string): TodoTask | null => {
    const t = td.tasks.find((x) => x.id === id) ?? td.allTasks.find((x) => x.id === id) ?? null;
    return t && !t.pendingDone ? t : null;
  };

  const sincronizar = () => {
    if (!popover) return;
    if (!tareaViva(popover.id)) return cerrarPopover();
    if (!popover.ancla.isConnected) {
      const nueva = buscarAncla(popover.id, popover.ultimaCaja);
      if (!nueva) return cerrarPopover();
      popover.ancla = nueva;
      popover.preferido = ladoDe(nueva);
    }
    colocar(popover);
  };

  const vigilarDetailTaskId = () => {
    const id = app.estado.detailTaskId;
    if (id !== null && !td.allTasks.some((t) => t.id === id) && !td.tasks.some((t) => t.id === id)) app.estado.poner({ detailTaskId: null });
  };

  const sincronizarComposer = () => {
    const draft = app.estado.draft === null ? app.estado.taskDraft : null;
    if (draft === null) ocultarBorrador();
    else mostrarBorrador(draft);
  };

  const programar = () => {
    if (programado) return;
    programado = true;
    queueMicrotask(() => {
      programado = false;
      sincronizarComposer();
      sincronizar();
      vigilarDetailTaskId();
    });
  };

  const alPulsar = (ev: PointerEvent) => {
    const t = ev.target instanceof Element ? ev.target : null;
    const e = t?.closest<HTMLElement>("[data-tarea]") ?? null;
    pista = e && e.dataset.tarea ? { id: e.dataset.tarea, caja: e.getBoundingClientRect() } : null;
    if (popover && t && !t.closest("[data-tarea-detalle],[data-sel-menu]") && !popover.ancla.contains(t)) cerrarPopover();
  };
  document.addEventListener("pointerdown", alPulsar, true);

  const quitar = [
    app.estado.suscribir(programar),
    app.tienda.suscribir(programar),
    td.suscribir(programar),
    app.ranuras.suscribirTareas(programar),
    app.ranuras.alInteractuar("abrir-tarea", ({ tarea, ancla }) => {
      if (popover?.id === tarea.id && popover.ancla.isConnected) return true;
      abrirPopover(tarea, ancla);
      return true;
    }),
    app.atajos.registrar({
      id: "tarea:nueva", combo: "r",
      accion: () => {
        if (!td.disponible) avisarSinTodoist(app);
        else app.estado.poner({ taskDraft: nuevoTaskDraft({ day: app.estado.focusDate }) });
      },
    }),
    app.atajos.registrar({
      id: "tarea:enter", combo: "Enter", enCampos: true,
      cuando: () => borrador !== null || popover !== null,
      accion: () => {
        if (borrador) return borrador.form.intro();
        popover?.form.guardar();
        return true;
      },
    }),
    app.atajos.registrar({
      id: "tarea:escape", combo: "Escape", enCampos: true,
      cuando: () => borrador !== null || popover !== null,
      accion: () => {
        if (app.estado.detailTaskId !== null) return false;
        cerrarPopover();
        app.estado.poner({ draft: null, taskDraft: null, editingEventId: null });
        return true;
      },
    }),
  ];
  programar();

  return () => {
    document.removeEventListener("pointerdown", alPulsar, true);
    quitar.forEach((f) => f());
    cerrarPopover();
    ocultarBorrador();
    for (const e of [...saliendo.keys()]) quitarSaliente(e);
  };
}
