import { invoke } from "@tauri-apps/api/core";
import { exportar, importar, serialize, type Documento } from "../modelo";
import { destinoComando } from "../nube";


export type CodigoError =
  | "conflicto" | "solo_lectura" | "no_existe" | "id_invalido" | "json" | "io" | "sin_escritura" | "ruta" | "nube_incompleta" | "modo_local";

export class ErrorBiblioteca extends Error {
  constructor(readonly codigo: CodigoError, mensaje: string) {
    super(mensaje);
  }
}

export interface Rutas { biblioteca: string; imagenes: string; aislada: boolean; soloLectura: boolean }
export interface ResumenPagina { id: string; nombre: string; carpeta: string | null }
export interface Carpeta { id: string; nombre: string; madre: string | null }
export interface Listado { paginas: ResumenPagina[]; carpetas: Carpeta[] }
export interface Pagina { id: string; nombre: string; version: number; documento: Documento }

interface PaginaCruda { id: string; nombre: string; version: number; documento: string }

let modoPendiente: Promise<unknown> = Promise.resolve();

export function retenerLlamadasHasta(pendiente: Promise<unknown>): void {
  modoPendiente = pendiente.then(() => undefined, () => undefined);
}

async function llamar<T>(comando: string, args?: Record<string, unknown>): Promise<T> {
  try {
    await modoPendiente;
    return await invoke<T>(destinoComando(comando), args);
  } catch (e) {
    const err = e as { codigo?: CodigoError; mensaje?: string };
    if (err && typeof err === "object" && err.codigo) throw new ErrorBiblioteca(err.codigo, err.mensaje ?? err.codigo);
    throw e;
  }
}

export const rutas = () => llamar<Rutas>("rutas");
export const listar = () => llamar<Listado>("listar");

export async function abrir(id: string): Promise<Pagina> {
  const p = await llamar<PaginaCruda>("abrir", { id });
  return { ...p, documento: JSON.parse(p.documento) as Documento };
}

export const version = (id: string) => llamar<number>("version", { id });

export const crear = (nombre = "Lienzo nuevo", carpeta: string | null = null, documento?: Documento) =>
  llamar<ResumenPagina>("crear", { nombre, carpeta, documento: documento ? serialize(documento) : null });

export const guardar = (id: string, versionEsperada: number, documento: Documento) =>
  llamar<number>("guardar", { id, versionEsperada, documento: serialize(documento) });

export const renombrarPagina = (id: string, nombre: string) => llamar<number>("renombrar_pagina", { id, nombre });
export const moverPagina = (id: string, carpeta: string | null) => llamar<void>("mover_pagina", { id, carpeta });
export const borrarPagina = (id: string) => llamar<void>("borrar_pagina", { id });

export const crearCarpeta = (nombre = "Carpeta nueva", madre: string | null = null) =>
  llamar<Carpeta>("crear_carpeta", { nombre, madre });
export const renombrarCarpeta = (id: string, nombre: string) => llamar<void>("renombrar_carpeta", { id, nombre });
export const moverCarpeta = (id: string, madre: string | null) => llamar<void>("mover_carpeta", { id, madre });
export const borrarCarpeta = (id: string) => llamar<void>("borrar_carpeta", { id });


export async function importarSfmap(textoArchivo: string): Promise<ResumenPagina & { enlacesOmitidos: number }> {
  const imp = importar(textoArchivo);
  const p = await crear(imp.nombre, null, imp.documento);
  return { ...p, enlacesOmitidos: imp.enlacesOmitidos };
}

export async function exportarSfmap(id: string, plantilla = false) {
  const p = await abrir(id);
  return exportar(p.nombre, p.documento, plantilla);
}
