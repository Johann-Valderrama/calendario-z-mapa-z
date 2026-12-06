import { invoke } from "@tauri-apps/api/core";
import type { TransporteGoogle } from "./cliente";

export const transporteTauri: TransporteGoogle = async (p) => {
  const r = await invoke<{ estado: number; cuerpo: string }>("google_pedir", {
    cuenta: p.cuenta,
    metodo: p.metodo,
    ruta: p.ruta,
    query: p.query,
    cuerpo: p.cuerpo ?? null,
  });
  return { estado: r.estado, cuerpo: r.cuerpo };
};
