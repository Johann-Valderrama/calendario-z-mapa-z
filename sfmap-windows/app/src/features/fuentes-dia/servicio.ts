import { invoke } from "@tauri-apps/api/core";
import type { Servicio } from "./tipos";

export const servicioTauri: Servicio = {
  calendario: (desde, hasta) => invoke("plugin:fuentes-dia|calendario", { desde, hasta }),
  tareas: () => invoke("plugin:fuentes-dia|tareas"),
  completadas: (desde, hasta) => invoke("plugin:fuentes-dia|completadas", { desde, hasta }),
  cerrarTarea: (id) => invoke("plugin:fuentes-dia|cerrar_tarea", { id }),
  archivo: (nombre) => invoke("plugin:fuentes-dia|archivo", { nombre }),
  cuentas: () => invoke("plugin:fuentes-dia|cuentas"),
};
