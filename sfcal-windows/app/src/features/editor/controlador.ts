import type { App, DraftEvent } from "../app";
import { tarjetaBorrador } from "../cromo";
import type { CalEvent } from "../modelo";
import { montarFormulario, type EditorMontado } from "./formulario";
import { colocarPopover, type Caja } from "./logica";

const ANCHO = 460;
const MS_FUNDIDO = 160;

interface Borrador {
  id: string;
  form: EditorMontado;
  envoltura: HTMLElement;
}

interface Popover {
  id: string;
  ancla: HTMLElement;
  ultimaCaja: DOMRect;
  preferido: "derecha" | "abajo";
  el: HTMLElement;
  form: EditorMontado;
  quitar: () => void;
}

const selector = (id: string) => `[data-evento-id="${CSS.escape(id)}"],[data-evento="${CSS.escape(id)}"]`;
const visible = (e: Element) => e.getClientRects().length > 0;

export function montarControlador(app: App): () => void {
  const region = app.region("superposiciones");
  let borrador: Borrador | null = null;
  const saliendo = new Map<HTMLElement, ReturnType<typeof setTimeout>>();
  let popover: Popover | null = null;
  let pista: { id: string; caja: DOMRect } | null = null;
  let programado = false;

  const cerrar = () => app.estado.poner({ draft: null, editingEventId: null });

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

  const mostrarBorrador = (draft: DraftEvent) => {
    if (borrador?.id === draft.id) return;
    ocultarBorrador();
    for (const e of [...saliendo.keys()]) quitarSaliente(e);
    const envoltura = document.createElement("div");
    envoltura.dataset.editorBorrador = "";
    const form = montarFormulario({ app, modo: { tipo: "borrador", draft }, portal: region, cerrar });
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
    const c = colocarPopover(caja, ANCHO, p.el.offsetHeight, capa.width, capa.height, p.preferido);
    p.el.style.left = `${Math.round(c.x)}px`;
    p.el.style.top = `${Math.round(c.y)}px`;
    p.el.style.setProperty("--ed-flecha", `${Math.round(c.flecha)}px`);
    p.el.dataset.lado = c.lado;
  };

  const cerrarPopover = () => {
    if (!popover) return;
    const p = popover;
    popover = null;
    p.quitar();
    p.form.limpiar();
    p.el.remove();
  };

  const abrirPopover = (evento: CalEvent, ancla: HTMLElement) => {
    const el = document.createElement("div");
    el.className = "ed-popover";
    el.dataset.testid = "editor-popover";
    el.style.visibility = "hidden";
    const flecha = document.createElement("div");
    flecha.className = "ed-popover-flecha";
    const contenido = document.createElement("div");
    contenido.className = "ed-popover-contenido";
    const form = montarFormulario({ app, modo: { tipo: "edicion", evento }, portal: region, cerrar });
    contenido.append(form.raiz);
    el.append(flecha, contenido);
    region.append(el);
    const reposicionar = () => popover && colocar(popover);
    document.addEventListener("scroll", reposicionar, true);
    window.addEventListener("resize", reposicionar);
    const p: Popover = {
      id: evento.id, ancla, ultimaCaja: ancla.getBoundingClientRect(), el, form,
      preferido: ancla.tagName === "BUTTON" ? "abajo" : "derecha",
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

  const sincronizar = () => {
    const draft = app.estado.draft;
    if (draft !== null) {
      cerrarPopover();
      mostrarBorrador(draft);
      return;
    }
    ocultarBorrador();
    const id = app.estado.editingEventId;
    if (id === null) {
      cerrarPopover();
      return;
    }
    const evento = app.tienda.event(id);
    if (popover && popover.id === id && evento) {
      if (!popover.ancla.isConnected) {
        const nueva = buscarAncla(id, popover.ultimaCaja);
        if (nueva) {
          popover.ancla = nueva;
          popover.preferido = nueva.tagName === "BUTTON" ? "abajo" : "derecha";
        } else return soltar(id);
      }
      colocar(popover);
      return;
    }
    cerrarPopover();
    const ancla = evento ? buscarAncla(id, pista?.id === id ? pista.caja : null) : null;
    if (!evento || !ancla) return soltar(id);
    abrirPopover(evento, ancla);
  };

  function soltar(id: string): void {
    cerrarPopover();
    queueMicrotask(() => app.estado.editingEventId === id && app.estado.poner({ editingEventId: null }));
  }

  const programar = () => {
    if (programado) return;
    programado = true;
    queueMicrotask(() => {
      programado = false;
      sincronizar();
    });
  };

  const alPulsar = (ev: PointerEvent) => {
    const t = ev.target instanceof Element ? ev.target : null;
    const e = t?.closest<HTMLElement>("[data-evento-id],[data-evento]") ?? null;
    pista = e ? { id: e.dataset.eventoId ?? e.dataset.evento ?? "", caja: e.getBoundingClientRect() } : null;
    if (popover && t && !t.closest("[data-editor],[data-sel-menu]") && !popover.ancla.contains(t)) {
      app.estado.poner({ editingEventId: null });
    }
  };
  document.addEventListener("pointerdown", alPulsar, true);

  const quitar = [
    app.estado.suscribir(programar),
    app.tienda.suscribir(programar),
    app.ranuras.alInteractuar("abrir-evento", ({ evento }) => {
      app.estado.poner({ editingEventId: evento.id });
      sincronizar();
      return true;
    }),
    app.atajos.registrar({
      id: "editor:enter", combo: "Enter", enCampos: true,
      cuando: () => borrador !== null || popover !== null,
      accion: () => {
        if (document.activeElement instanceof HTMLTextAreaElement) return false;
        (borrador?.form ?? popover?.form)?.guardar();
        return true;
      },
    }),
    app.atajos.registrar({
      id: "editor:escape", combo: "Escape", enCampos: true,
      cuando: () => borrador !== null || popover !== null,
      accion: () => {
        if (app.estado.detailTaskId !== null) return false;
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
