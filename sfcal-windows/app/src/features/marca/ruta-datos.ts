import { invoke } from "@tauri-apps/api/core";

export function rutaVisible(carpeta: string, archivo: string): string {
  const dir = carpeta.replace(/[\\/]+$/, "");
  const sep = dir.includes("/") ? "/" : "\\";
  const win = /^[A-Za-z]:|\\/.test(dir);
  const m = win
    ? /^[A-Za-z]:[\\/]Users[\\/][^\\/]+[\\/]AppData[\\/]Roaming([\\/].+)$/i.exec(dir)
    : /^\/(?:Users|home)\/[^/]+(\/.+)$/.exec(dir);
  const base = m ? (win ? "%APPDATA%" : "~") + m[1] : dir;
  return `${base}${sep}${archivo}`;
}

let carpeta: Promise<string | null> | null = null;

export function carpetaDeDatos(): Promise<string | null> {
  return (carpeta ??= invoke<string>("carpeta_datos").catch(() => null));
}

export async function rutaDeDatos(archivo: string, predeterminada: string): Promise<string> {
  const dir = await carpetaDeDatos();
  return dir ? rutaVisible(dir, archivo) : `${predeterminada}/${archivo}`;
}
