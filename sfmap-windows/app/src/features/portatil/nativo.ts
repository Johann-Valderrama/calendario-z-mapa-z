import { invoke } from "@tauri-apps/api/core";
import { listen } from "@tauri-apps/api/event";


const cmd = (c: string) => `plugin:asociacion|${c}`;

async function llamar<T>(c: string, args?: Parameters<typeof invoke>[1], op?: Parameters<typeof invoke>[2]): Promise<T> {
  try {
    return await invoke<T>(cmd(c), args, op);
  } catch (e) {
    throw e instanceof Error ? e : new Error(String(e));
  }
}

export const enTauri = (): boolean => typeof window !== "undefined" && "__TAURI_INTERNALS__" in window;

export const pendientes = () => llamar<string[]>("pendientes");
export const elegirAbrir = () => llamar<string | null>("elegir_abrir");
export const elegirGuardar = (nombre: string, tipo: "sfmap" | "png", titulo?: string) =>
  llamar<string | null>("elegir_guardar", { nombre, tipo, titulo: titulo ?? null });
export const leer = (ruta: string) => llamar<string>("leer", { ruta });
export const escribir = (ruta: string, datos: Uint8Array) =>
  llamar<void>("escribir", datos, { headers: { ruta: encodeURIComponent(ruta) } });
export const revelar = (ruta: string) => llamar<void>("revelar", { ruta });

export function alLlegarArchivos(f: () => void): Promise<() => void> {
  return listen("asociacion:archivos", () => f());
}
