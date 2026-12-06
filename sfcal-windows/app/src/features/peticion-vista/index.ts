import { invoke } from "@tauri-apps/api/core";
import { getCurrentWindow } from "@tauri-apps/api/window";
import { MODOS, type App, type ModoVista } from "../app";

export interface PuertasPeticion {
  consumir(): Promise<string | null>;
  alVolverAlFrente(cb: () => void): Promise<() => void>;
}

export const puertasTauri: PuertasPeticion = {
  consumir: () => invoke<string | null>("peticion_vista_consumir"),
  alVolverAlFrente: (cb) => getCurrentWindow().onFocusChanged(({ payload }) => { if (payload) cb(); }),
};

const esModo = (v: string): v is ModoVista => MODOS.some((m) => m.id === v);

export function aplicarVista(app: App, vista: string | null): boolean {
  if (vista === null || !esModo(vista)) return false;
  if (app.estado.mode !== vista) app.estado.setMode(vista);
  return true;
}

export function activarPeticionVista(app: App, p: PuertasPeticion = puertasTauri): () => void {
  const revisar = () => { void p.consumir().then((v) => aplicarVista(app, v), () => false); };
  let quitar: (() => void) | null = null;
  let apagada = false;
  revisar();
  void p.alVolverAlFrente(revisar).then((q) => { if (apagada) q(); else quitar = q; }, () => {});
  return () => { apagada = true; quitar?.(); };
}
