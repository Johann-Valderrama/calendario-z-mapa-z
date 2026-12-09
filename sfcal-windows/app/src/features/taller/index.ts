import { invoke } from "@tauri-apps/api/core";
import type { App } from "../app";
import { activarTodoist, type EstadoTodoist } from "../todoist";
import { crearTodoistLocal, type DatosTareas } from "./todoist-local";

export { crearTodoistLocal, SIN_TAREAS, type DatosTareas } from "./todoist-local";

export interface AlmacenTareasTaller {
  leer(): Promise<Partial<DatosTareas> | null>;
  guardar(d: DatosTareas): Promise<void>;
}

const ALMACEN_RUST: AlmacenTareasTaller = {
  leer: () => invoke<Partial<DatosTareas> | null>("taller_leer_tareas"),
  guardar: (datos) => invoke("taller_guardar_tareas", { datos }),
};

export function leerModoTaller(): Promise<boolean> {
  return invoke<boolean>("modo_taller").catch(() => false);
}

/** Los eventos no se tocan aquí: el proveedor local que trae `crearApp` ya confirma al instante y guarda la caché. */
export function activarTaller(app: App, almacen: AlmacenTareasTaller = ALMACEN_RUST): EstadoTodoist {
  const cargar = almacen.leer().catch((e) => {
    console.warn("[sfcal] tareas del taller ignoradas:", e);
    return null;
  });
  return activarTodoist(app, { transporte: crearTodoistLocal(cargar, (d) => almacen.guardar(d)), siempreDisponible: true });
}
