import { createHash } from "node:crypto";
import { readFileSync, existsSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

export const RAIZ = join(dirname(fileURLToPath(import.meta.url)), "..", "..");
export const CARPETA_MARCAS = join(RAIZ, "kit-comun", "marcas");

export const APPS = { sfmap: "sfmap-windows/app", sfcal: "sfcal-windows/app" };

export const MARCAS = [
  { id: "z", conf: "tauri.conf.json", modo: "interna" },
];

export const rutaApp = (app, raiz = RAIZ) => join(raiz, APPS[app]);
export const sha256 = (buf) => createHash("sha256").update(buf).digest("hex");
export const leerTexto = (ruta) => readFileSync(ruta, "utf8");
export const leerJson = (ruta) => JSON.parse(leerTexto(ruta));
export const shaDe = (ruta) => (existsSync(ruta) ? sha256(readFileSync(ruta)) : null);

export function mezclar(base, parche) {
  if (parche === null || typeof parche !== "object" || Array.isArray(parche)) return parche;
  const salida = base !== null && typeof base === "object" && !Array.isArray(base) ? { ...base } : {};
  for (const [k, v] of Object.entries(parche)) salida[k] = mezclar(salida[k], v);
  return salida;
}

export function confEfectiva(app, marca, raiz = RAIZ) {
  const dir = join(rutaApp(app, raiz), "src-tauri");
  const base = leerJson(join(dir, MARCAS[0].conf));
  return marca.conf === MARCAS[0].conf ? base : mezclar(base, leerJson(join(dir, marca.conf)));
}

export const wxlDe = (conf) => conf.bundle.windows.wix.language["es-ES"].localePath;
