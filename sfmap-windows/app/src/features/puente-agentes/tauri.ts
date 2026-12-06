import { invoke } from "@tauri-apps/api/core";
import { listen } from "@tauri-apps/api/event";

export const EVENTO = "puente-api-peticion";

export interface PeticionApi { id: string; herramienta: unknown; args: unknown; ctx: { cliente: string; fase: "validar" | "ejecutar"; clave?: string; semilla?: string } }

export const hayTauri = () => typeof window !== "undefined" && "__TAURI_INTERNALS__" in window;

export const iniciar = (nube: boolean) => invoke<string>("plugin:puente|iniciar", { nube });
export const leerOrden = () => invoke<unknown>("plugin:puente|leer_orden");
export const escribirSeleccion = (dato: unknown) => invoke<void>("plugin:puente|escribir_seleccion", { dato });
export const escribirDocumento = (dato: unknown) => invoke<void>("plugin:puente|escribir_documento", { dato });
export const apiIniciar = () => invoke<void>("plugin:puente|api_iniciar");
export const apiResponder = (id: string, respuesta: unknown) => invoke<void>("plugin:puente|api_responder", { id, respuesta });

export const escucharPeticiones = (f: (p: PeticionApi) => void) => listen<PeticionApi>(EVENTO, (ev) => f(ev.payload));
