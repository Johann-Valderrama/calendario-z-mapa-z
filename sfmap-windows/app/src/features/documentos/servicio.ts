import { invoke } from "@tauri-apps/api/core";

export interface DocResuelto {
  archivo: string;
  relativa: string;
  fragmento: string | null;
  url: string | null;
  sha256: string | null;
}

export interface Recorte { x: number; y: number; ancho: number; alto: number; escala: number }

export const esHtml = (ruta: string): boolean => /\.html?$/i.test(ruta.split("#")[0]);

export const raizDocumentos = (): Promise<string> => invoke<string>("plugin:documentos|raiz");

export const resolverDoc = (ruta: string): Promise<DocResuelto> => invoke<DocResuelto>("plugin:documentos|resolver", { ruta });

export const leerTextoDoc = (ruta: string): Promise<string> => invoke<string>("plugin:documentos|leer_texto", { ruta });

export const abrirHtml = (ruta: string): Promise<DocResuelto> => invoke<DocResuelto>("plugin:documentos|abrir_html", { ruta });

export async function claveCache(ruta: string): Promise<string> {
  const h = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(ruta));
  return [...new Uint8Array(h)].map((b) => b.toString(16).padStart(2, "0")).join("");
}

export async function leerCacheHtml(ruta: string): Promise<Uint8Array | null> {
  const b = await invoke<ArrayBuffer>("plugin:documentos|cache_leer", { clave: await claveCache(ruta) });
  return b.byteLength > 0 ? new Uint8Array(b) : null;
}

export async function capturarHtml(r: Recorte): Promise<Uint8Array> {
  const b64 = await invoke<string>("plugin:documentos|capturar_html", { ...r });
  return Uint8Array.from(atob(b64), (c) => c.charCodeAt(0));
}

export async function guardarCacheHtml(ruta: string, png: Uint8Array): Promise<void> {
  await invoke<void>("plugin:documentos|cache_guardar", { clave: await claveCache(ruta), png: [...png] });
}
