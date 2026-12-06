import { invoke } from "@tauri-apps/api/core";
import { aCache, desdeCache, type EstadoCacheJson } from "./cache";
import type { CalAccount, EstadoCache, Preferencias } from "./tipos";

export async function leerCache(): Promise<EstadoCache | null> {
  const w = await invoke<EstadoCacheJson | null>("leer_cache");
  return w ? desdeCache(w) : null;
}

export async function guardarCache(estado: EstadoCache): Promise<void> {
  await invoke("guardar_cache", { estado: aCache(estado) });
}

export function listarCuentas(): Promise<CalAccount[]> {
  return invoke<CalAccount[]>("listar_cuentas");
}

export function todoistDisponible(): Promise<boolean> {
  return invoke<boolean>("todoist_disponible");
}

export function leerPreferencias(): Promise<Preferencias> {
  return invoke<Preferencias>("leer_preferencias");
}

export async function guardarPreferencias(preferencias: Preferencias): Promise<void> {
  await invoke("guardar_preferencias", { preferencias });
}
