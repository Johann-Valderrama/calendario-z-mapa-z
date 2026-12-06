import { invoke } from "@tauri-apps/api/core";

export async function guardarTokenTodoist(token: string): Promise<void> {
  try {
    await invoke("guardar_token_todoist", { token });
  } catch (e) {
    throw new Error(typeof e === "string" ? e : e instanceof Error ? e.message : "No se pudo guardar el token. Qué hacer: vuelve a intentar.");
  }
}
