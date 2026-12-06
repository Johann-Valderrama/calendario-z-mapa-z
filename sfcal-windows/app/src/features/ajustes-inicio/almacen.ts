import { invoke } from "@tauri-apps/api/core";

export interface InfoInicio {
  disponible: boolean;
  activo: boolean;
  primeraVez: boolean;
}

export interface AlmacenInicio {
  estado(): Promise<InfoInicio>;
  fijar(activo: boolean): Promise<boolean>;
  visto(): Promise<void>;
  salir(): Promise<void>;
}

export const almacenTauri: AlmacenInicio = {
  estado: () => invoke<InfoInicio>("inicio_estado"),
  fijar: (activo) => invoke<boolean>("inicio_fijar", { activo }),
  visto: () => invoke<void>("inicio_visto"),
  salir: () => invoke<void>("salir"),
};
