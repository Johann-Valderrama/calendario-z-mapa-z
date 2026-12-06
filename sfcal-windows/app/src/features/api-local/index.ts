import { invoke } from "@tauri-apps/api/core";
import { listen } from "@tauri-apps/api/event";
import type { App } from "../app";
import { todoistDe } from "../todoist";
import { atender } from "./atender";
import type { Args, Ctx } from "./comun";

export { atender, type Respuesta } from "./atender";
export type { Args, Ctx, Entorno, Salida } from "./comun";

interface Peticion {
  id: string;
  herramienta: string;
  args: Args;
  ctx: Ctx;
}

export async function activarApiLocal(app: App): Promise<() => void> {
  const quitar = await listen<Peticion>("api-peticion", ({ payload: p }) => {
    void atender({ app, todoist: todoistDe(app) }, p.herramienta, p.args ?? {}, p.ctx ?? {})
      .then((respuesta) => invoke("api_responder", { id: p.id, respuesta }))
      .catch((e) => console.error("[sfcal] no se pudo responder a la API local:", e));
  });
  try {
    await invoke("api_listo");
  } catch (e) {
    console.warn("[sfcal] la API local no arrancó:", e);
  }
  return quitar;
}
