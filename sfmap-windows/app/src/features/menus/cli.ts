import { invoke } from "@tauri-apps/api/core";
import { exportarSfmap, importarSfmap } from "../biblioteca";
import { mensajeImportar } from "../portatil";
import type { Cli } from "./argumentos";

const una = (s: string) => s.replace(/\s+/g, " ").trim();
const mensaje = (e: unknown) => una(e instanceof Error ? e.message : String(e));

export interface Disco {
  leer(ruta: string): Promise<string>;
  escribir(ruta: string, datos: Uint8Array): Promise<void>;
}
export const discoReal: Disco = {
  leer: (ruta) => invoke<string>("plugin:asociacion|leer", { ruta }),
  escribir: (ruta, datos) => invoke<void>("plugin:asociacion|escribir", datos, { headers: { ruta: encodeURIComponent(ruta) } }),
};

export async function ejecutarCli(cli: Cli, disco: Disco = discoReal): Promise<{ codigo: number; linea: string }> {
  if (cli.modo === "importar") {
    let texto: string | null = null;
    try {
      texto = await disco.leer(cli.archivo);
      const p = await importarSfmap(texto);
      return { codigo: 0, linea: `IMPORT_OK ${p.id}` };
    } catch (e) {
      return { codigo: 1, linea: `IMPORT_ERROR ${una(texto === null ? mensaje(e) : mensajeImportar(texto, e))}` };
    }
  }
  try {
    const { texto, enlacesOmitidos } = await exportarSfmap(cli.id, cli.plantilla);
    const datos = new TextEncoder().encode(texto);
    await disco.escribir(cli.salida, datos);
    return { codigo: 0, linea: `EXPORT_SFMAP_OK ${datos.length} bytes · ${enlacesOmitidos} enlaces locales omitidos` };
  } catch (e) {
    return { codigo: 1, linea: `EXPORT_SFMAP_ERROR ${mensaje(e)}` };
  }
}

export class SinVentana extends Error {
  constructor() { super("modo sin ventana (--portable-*): el arranque normal no corre"); this.name = "SinVentana"; }
}

export async function correrCli(cli: Cli): Promise<void> {
  const { codigo, linea } = await ejecutarCli(cli);
  await invoke("plugin:argumentos|terminar", { codigo, linea });
}
