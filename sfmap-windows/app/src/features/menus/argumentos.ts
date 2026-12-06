import { lateralDe } from "../lateral";
import { pedirApertura } from "../primer-arranque";
import type { Lienzo } from "../lienzo";
import { temaPorNombre } from "../tema";

export type Cli =
  | { modo: "importar"; archivo: string }
  | { modo: "exportar"; id: string; salida: string; plantilla: boolean };

export interface Argumentos { tema: "claro" | "oscuro" | null; pagina: string | null; cli: Cli | null }

const SIN_ARGUMENTOS: Argumentos = { tema: null, pagina: null, cli: null };
const texto = (v: unknown): string | null => (typeof v === "string" && v !== "" ? v : null);

export function leerArgumentos(crudo: unknown = (globalThis as { __sfmapArgs?: unknown }).__sfmapArgs): Argumentos {
  if (!crudo || typeof crudo !== "object") return SIN_ARGUMENTOS;
  const a = crudo as Record<string, unknown>;
  const tema = a.tema === "claro" || a.tema === "oscuro" ? a.tema : null;
  let cli: Cli | null = null;
  const c = a.cli as Record<string, unknown> | null | undefined;
  if (c && typeof c === "object") {
    if (c.modo === "importar" && texto(c.archivo)) cli = { modo: "importar", archivo: c.archivo as string };
    else if (c.modo === "exportar" && texto(c.id) && texto(c.salida)) {
      cli = { modo: "exportar", id: c.id as string, salida: c.salida as string, plantilla: c.plantilla === true };
    }
  }
  return { tema, pagina: texto(a.pagina), cli };
}

export function aplicarTemaArgumento(lienzo: Lienzo, nombre: "claro" | "oscuro"): void {
  (window as unknown as { __sfmapTemaArgumento?: string }).__sfmapTemaArgumento = nombre;
  const poner = () => lienzo.ponerTema(temaPorNombre(nombre));
  poner();
  queueMicrotask(() => {
    const listo = (window as unknown as { __sfmap?: { listo?: Promise<unknown> } }).__sfmap?.listo;
    void Promise.resolve(listo).then(poner, poner);
  });
}

export function pedirPaginaArgumento(lienzo: Lienzo, id: string): void {
  pedirApertura(id);
  lateralDe(lienzo)?.ponerAbierto(false);
}
