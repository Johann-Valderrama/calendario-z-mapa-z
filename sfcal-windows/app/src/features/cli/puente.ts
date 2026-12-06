import { invoke } from "@tauri-apps/api/core";
import type { ModoCli } from "./logica";

export async function leerModoCli(): Promise<ModoCli> {
  try {
    return await invoke<ModoCli>("cli_modo");
  } catch {
    return { modo: "gui" };
  }
}

export function terminar(lineas: string[], codigo: number): Promise<void> {
  return invoke<void>("cli_terminar", { lineas, codigo });
}

export function capturar(salida: string, ancho: number, alto: number): Promise<void> {
  return invoke<void>("cli_capturar", { salida, ancho, alto });
}
