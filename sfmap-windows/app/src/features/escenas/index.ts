import { Lienzo, listarGestos, registrarGesto, SesionPagina, type Almacen } from "../lienzo";
import { activarEnlaces } from "../enlaces";
import { entornoReal } from "../hojas-dev";
import { barraPanelFueraDePantalla } from "./barra-panel";
import { costeDelPanelReal, pruebaCentroDeMando, type OpcionesCentroDeMando } from "./centro-de-mando";
import { correrEscena, type App, type Opciones } from "./correr";
import { lineasTrazadas, ponerSumidero, traza } from "./traza";

export { correrEscena, type App, type Opciones } from "./correr";
export { estadoParaSonda } from "./sonda";
export { lineasTrazadas } from "./traza";

export const ESCENAS = [
  "rail", "ajustes", "tinta", "figura", "barra", "puerto", "puerto-medio", "surtido", "paginas", "espacios", "oscuro", "claro",
  "nota", "conectar-medio", "diagonal", "flechas", "prueba", "sonda-tinta", "goma", "opsroom", "centro-de-mando", "barra-panel",
] as const;

export const RETARDO_ESCENA_S = 2.2;

export function escenaPedida(crudo: unknown = (globalThis as { __sfmapArgs?: unknown }).__sfmapArgs): string | null {
  const v = (crudo as { escena?: unknown } | null | undefined)?.escena;
  return typeof v === "string" && v.length > 0 ? v : null;
}

export function activarEscenas(lienzo: Lienzo, sesion: SesionPagina, op: Opciones = {}): () => void {
  const app: App = { lienzo, sesion };
  Object.assign(window, { __sfmapEscenas: { lineas: () => [...lineasTrazadas()], correr: (n: string) => correrEscena(n, app, op) } });
  const nombre = escenaPedida();
  if (!nombre) return () => undefined;
  const t = setTimeout(() => correrEscena(nombre, app, op), RETARDO_ESCENA_S * 1000);
  return () => clearTimeout(t);
}

export type EscenaSinVentana = "barra-panel" | "centro-de-mando";

async function centroDeMandoFueraDePantalla(op: OpcionesCentroDeMando): Promise<void> {
  const caja = document.createElement("div");
  caja.style.cssText = "position:fixed;left:-20000px;top:0;width:1800px;height:1000px;overflow:hidden";
  const canvas = document.createElement("canvas");
  canvas.style.cssText = "width:1800px;height:1000px;display:block";
  caja.append(canvas);
  document.body.append(caja);
  const l = new Lienzo(canvas);
  const gestos = listarGestos();
  const puerta = (window as unknown as { __sfmapEnlaces?: unknown }).__sfmapEnlaces;
  const quitarEnlaces = activarEnlaces(l, new SesionPagina(l, SIN_ALMACEN));
  try {
    await op.cargarDia?.();
    await pruebaCentroDeMando(l, op);
    await costeDelPanelReal(l);
  } finally {
    quitarEnlaces();
    for (const g of gestos) if (!listarGestos().some((x) => x.id === g.id)) registrarGesto(g);
    Object.assign(window, { __sfmapEnlaces: puerta });
    l.destruir();
    caja.remove();
  }
}

const SIN_ALMACEN: Almacen = {
  abrir: async () => { throw new Error("la escena no abre paginas"); },
  guardar: async (_id, version) => version,
};

export async function correrEscenaSinVentana(nombre: EscenaSinVentana, op: Opciones = {}): Promise<{ codigo: number; lineas: string[] }> {
  const lineas: string[] = [];
  ponerSumidero((linea) => lineas.push(linea));
  try {
    traza(`escena: ${nombre}`);
    if (nombre === "barra-panel") await barraPanelFueraDePantalla(op.entorno ?? entornoReal);
    else await centroDeMandoFueraDePantalla(op);
  } catch (e) {
    lineas.push(`[sfmap] ESCENA_ERROR ${e instanceof Error ? e.message : String(e)}`);
  } finally {
    ponerSumidero(null);
  }
  const cierre = [...lineas].reverse().find((l) => / \d+\/\d+ pasos · /.test(l));
  return { codigo: cierre?.endsWith("TODO VERDE") ? 0 : 1, lineas };
}
