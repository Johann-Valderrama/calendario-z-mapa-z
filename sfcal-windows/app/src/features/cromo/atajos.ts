import { alternarTema } from "../tema";
import type { App } from "../app";
import type { Ventana } from "./ventana";

export function escapeEnCadena(app: App): boolean {
  const e = app.estado;
  if (e.detailTaskId !== null) {
    e.poner({ detailTaskId: null });
    return true;
  }
  if (e.isEditingSomething) {
    e.poner({ draft: null, taskDraft: null, editingEventId: null });
    return true;
  }
  e.poner({ selectedEventId: null });
  return false;
}

export function registrarAtajos(app: App, ventana: Ventana): () => void {
  const quitar: (() => void)[] = [];
  const reg = (id: string, combo: string | string[], accion: () => boolean | void) =>
    quitar.push(app.atajos.registrar({ id: `cromo:${id}`, combo, accion }));
  const e = app.estado;
  reg("hoy", "h", () => e.goToday());
  reg("anterior", "ArrowLeft", () => e.step(-1));
  reg("siguiente", "ArrowRight", () => e.step(1));
  reg("tema", ["t", "Ctrl+Shift+T"], () => void alternarTema(app));
  reg("zoom-mas", ["Ctrl++", "Ctrl+="], () => e.zoomIn());
  reg("zoom-menos", "Ctrl+-", () => e.zoomOut());
  reg("zoom-reset", "Ctrl+0", () => e.zoomReset());
  reg("lateral", "Ctrl+Shift+B", () => e.toggleSidebar());
  reg("escape", "Escape", () => escapeEnCadena(app));
  reg("minimizar", "Ctrl+M", () => ventana.minimizar());
  reg("salir", "Ctrl+Q", () => ventana.salir());
  return () => quitar.forEach((f) => f());
}
