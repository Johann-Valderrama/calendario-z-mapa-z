import { invoke } from "@tauri-apps/api/core";
import { fijarModo, type ModoBiblioteca } from "./modo";

export interface FilaMrr { date: string; mrr_cents: number | null; active_subs: number | null }
export interface MrrCrudo { filas: FilaMrr[] | null; fallo: string | null }

export const leerModo = () => invoke<ModoBiblioteca>("plugin:nube|modo");

export async function iniciarNube(): Promise<ModoBiblioteca> {
  const modo = await leerModo().catch((): ModoBiblioteca => ({ tipo: "local" }));
  fijarModo(modo);
  return modo;
}

export const leerMrr = () => invoke<MrrCrudo>("plugin:nube|mrr");
