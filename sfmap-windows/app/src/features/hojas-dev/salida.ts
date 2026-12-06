import { invoke } from "@tauri-apps/api/core";
import type { Lienzo, SesionPagina } from "../lienzo";

export interface Aplicacion { lienzo: Lienzo; sesion: SesionPagina }

export interface Entorno {
  cwd(): Promise<string>;
  temporal(): Promise<string>;
  leerTexto(ruta: string): Promise<string>;
  escribir(ruta: string, datos: Uint8Array): Promise<void>;
}

export interface Resultado { codigo: number; lineas: string[]; errores: string[] }

export const entornoReal: Entorno = {
  cwd: () => invoke<string>("plugin:relanzar|ruta_actual"),
  temporal: () => invoke<string>("plugin:relanzar|carpeta_temporal"),
  leerTexto: (ruta) => invoke<string>("plugin:relanzar|leer_herramienta", { ruta }),
  escribir: (ruta, datos) => invoke<void>("plugin:relanzar|escribir_herramienta", datos, { headers: { ruta: encodeURIComponent(ruta) } }),
};

const ABSOLUTA = /^([a-zA-Z]:[\\/]|[\\/]{2}|\/)/;

export function resolverRuta(cwd: string, ruta: string): string {
  if (ABSOLUTA.test(ruta)) return ruta;
  const sep = cwd.includes("\\") ? "\\" : "/";
  return `${cwd.replace(/[\\/]+$/, "")}${sep}${ruta.replace(/^\.[\\/]/, "")}`;
}

export function unir(carpeta: string, nombre: string): string {
  const sep = carpeta.includes("\\") ? "\\" : "/";
  return `${carpeta.replace(/[\\/]+$/, "")}${sep}${nombre}`;
}

export function aPngBytes(canvas: HTMLCanvasElement): Promise<Uint8Array> {
  return new Promise((ok, fallo) => {
    canvas.toBlob((b) => {
      if (!b) { fallo(new Error("toBlob no devolvio nada")); return; }
      void b.arrayBuffer().then((buf) => ok(new Uint8Array(buf)), fallo);
    }, "image/png");
  });
}

export async function guardarPng(entorno: Entorno, ruta: string, canvas: HTMLCanvasElement): Promise<void> {
  await entorno.escribir(ruta, await aPngBytes(canvas));
}

export const textoABytes = (s: string): Uint8Array => new TextEncoder().encode(s);

export async function cargarImagen(url: string): Promise<HTMLImageElement> {
  const img = new Image();
  img.src = url;
  await img.decode();
  return img;
}

export function lienzoNuevo(ancho: number, alto: number): { canvas: HTMLCanvasElement; ctx: CanvasRenderingContext2D } {
  const canvas = document.createElement("canvas");
  canvas.width = ancho;
  canvas.height = alto;
  const ctx = canvas.getContext("2d", { willReadFrequently: true });
  if (!ctx) throw new Error("No hay contexto 2D");
  return { canvas, ctx };
}

export async function terminar(r: Resultado): Promise<void> {
  await invoke("plugin:relanzar|salir", { codigo: r.codigo, lineas: r.lineas, errores: r.errores });
}
