import { invoke } from "@tauri-apps/api/core";

export interface CuentaConectada {
  etiqueta: string;
  email: string;
  permisos: "solo-usuario" | "heredados";
}

export interface PuenteConectar {
  revisarRed(): Promise<void>;
  abrirEnlace(cual: "llave" | "calendario"): Promise<void>;
  vigilarDescargas(): Promise<void>;
  buscarLlave(cualquiera: boolean): Promise<{ nombre: string } | null>;
  usarLlaveGuardada(etiqueta: string): Promise<boolean>;
  darPermiso(etiqueta: string, reemplazar: boolean): Promise<CuentaConectada>;
  reintentarCuenta(): Promise<CuentaConectada>;
  cancelar(): Promise<void>;
  olvidar(): Promise<void>;
  borrarLlave(): Promise<void>;
}

export const puenteTauri: PuenteConectar = {
  revisarRed: () => invoke("conectar_revisar_red"),
  abrirEnlace: (cual) => invoke("conectar_abrir_enlace", { cual }),
  vigilarDescargas: () => invoke("conectar_vigilar_descargas"),
  buscarLlave: (cualquiera) => invoke("conectar_buscar_llave", { cualquiera }),
  usarLlaveGuardada: (etiqueta) => invoke("conectar_usar_llave_guardada", { etiqueta }),
  darPermiso: (etiqueta, reemplazar) => invoke("conectar_dar_permiso", { etiqueta, reemplazar }),
  reintentarCuenta: () => invoke("conectar_reintentar_cuenta"),
  cancelar: () => invoke("conectar_cancelar"),
  olvidar: () => invoke("conectar_olvidar"),
  borrarLlave: () => invoke("conectar_borrar_llave"),
};
