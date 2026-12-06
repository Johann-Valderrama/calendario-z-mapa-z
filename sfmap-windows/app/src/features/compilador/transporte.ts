import { invoke } from "@tauri-apps/api/core";
import { avisoNoResponde, avisoSinToken, ErrorCompilador, type RespuestaCruda } from "./contrato";

export type Transporte = (paginaId: string, cuerpo: string) => Promise<RespuestaCruda>;

export interface FalloTransporte { codigo: "sin_token" | "no_responde"; mensaje: string }

export function traducirFallo(e: unknown): unknown {
  const f = e as Partial<FalloTransporte> | null;
  if (f && typeof f === "object" && typeof f.mensaje === "string") {
    if (f.codigo === "sin_token") return new ErrorCompilador(avisoSinToken(f.mensaje));
    if (f.codigo === "no_responde") return new ErrorCompilador(avisoNoResponde(f.mensaje));
  }
  return e;
}

export const transporteTauri: Transporte = (id, cuerpo) => invoke<RespuestaCruda>("plugin:compilador|recompilar", { id, cuerpo });
