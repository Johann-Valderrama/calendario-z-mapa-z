import type { App } from "../app";

export function borrarSeleccionado(app: App): boolean {
  const id = app.estado.selectedEventId;
  const evento = id === null ? null : app.tienda.event(id);
  if (evento === null) return false;
  void app.escrituras.borrarEvento(evento);
  app.estado.poner({ selectedEventId: null });
  return true;
}
