import type { App } from "../app";
import { ranuraEncabezado } from "../cromo";
import { almacenTauri, type AlmacenInicio } from "./almacen";
import { almacenBorrarTauri, ControlBorrarAgentes, type AlmacenBorrarAgentes } from "./borrar-agentes";
import { ControlInicio } from "./control";
import { montarPanel, type Panel } from "./panel";
import "./ajustes-inicio.css";

export type { AlmacenInicio, InfoInicio } from "./almacen";
export { ControlInicio } from "./control";
export { ControlBorrarAgentes, type AlmacenBorrarAgentes } from "./borrar-agentes";

const activas = new WeakMap<App, () => void>();

export interface OpcionesAjustesInicio {
  almacen?: AlmacenInicio;
  almacenBorrar?: AlmacenBorrarAgentes;
}

export function activarAjustesInicio(app: App, o: OpcionesAjustesInicio = {}): () => void {
  const previa = activas.get(app);
  if (previa) return previa;
  const control = new ControlInicio(o.almacen ?? almacenTauri);
  const borrar = new ControlBorrarAgentes(o.almacenBorrar ?? almacenBorrarTauri);
  let panel: Panel | null = null;
  const quitarMontaje = app.alMontar((a) => {
    panel = montarPanel(a.region("superposiciones"), ranuraEncabezado(a), control, borrar);
    void control.cargar().then((info) => {
      if (info.disponible && info.primeraVez) panel?.abrir();
    });
    return () => {
      panel?.quitar();
      panel = null;
    };
  });
  const quitar = () => {
    quitarMontaje();
    activas.delete(app);
  };
  activas.set(app, quitar);
  return quitar;
}
