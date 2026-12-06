import { invoke } from "@tauri-apps/api/core";
import type { Transporte } from "./cliente";

export const transporteTauri: Transporte = async (p) => {
  const r = await invoke<{ estado: number; cuerpo: string }>("todoist_pedir", {
    metodo: p.metodo,
    ruta: p.ruta,
    cuerpo: p.cuerpo ?? null,
  });
  return { estado: r.estado, cuerpo: r.cuerpo };
};
