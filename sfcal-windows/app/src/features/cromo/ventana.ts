import { invoke } from "@tauri-apps/api/core";

export interface Ventana {
  minimizar(): void;
  alternarMaximizada(): void;
  salir(): void;
  arrastrar?(): void;
}

function llamar(comando: string): void {
  invoke(comando).catch(() => undefined);
}

export const ventanaTauri: Ventana = {
  minimizar: () => llamar("minimizar"),
  alternarMaximizada: () => llamar("alternar_maximizada"),
  salir: () => llamar("salir"),
  arrastrar: () => llamar("plugin:window|start_dragging"),
};
