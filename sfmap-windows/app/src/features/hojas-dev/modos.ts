import { correrEscenaSinVentana, type EscenaSinVentana } from "../escenas";
import { ejecutarSondaDia } from "../fuentes-dia";
import { ejecutarExport, ejecutarFoto } from "../foto";
import { reiniciarCasillas } from "../widgets-tareas";
import { ejecutarBanco } from "./banco";
import { ejecutarCromo } from "./cromo";
import { ejecutarHojaDoc } from "./hoja-doc";
import { ejecutarIconos } from "./iconos";
import { ejecutarPiel } from "./piel";
import { entornoReal, terminar, type Aplicacion, type Entorno, type Resultado } from "./salida";

export interface Utileria { modo: string; valores: Record<string, string> }

type Ejecutor = (valores: Record<string, string>, entorno: Entorno, app: Aplicacion) => Promise<{ lineas: string[]; errores: string[] }>;

const EJECUTORES: Record<string, Ejecutor> = {
  iconos: ejecutarIconos,
  piel: ejecutarPiel,
  banco: ejecutarBanco,
  foto: ejecutarFoto,
  export: ejecutarExport,
  cromo: ejecutarCromo,
  "hoja-doc": ejecutarHojaDoc,
  "sonda-dia": ejecutarSondaDia,
};

export const ESCENAS_SIN_VENTANA: readonly EscenaSinVentana[] = ["barra-panel", "centro-de-mando"];

const mensaje = (e: unknown) => (e instanceof Error ? e.message : String(e)).replace(/\s+/g, " ").trim();

export function utileriaPedida(crudo: unknown = (globalThis as { __sfmapArgs?: unknown }).__sfmapArgs): Utileria | null {
  const u = (crudo as { utileria?: { modo?: unknown; valores?: unknown } } | null | undefined)?.utileria;
  if (!u || typeof u.modo !== "string" || !(u.modo in EJECUTORES || ESCENAS_SIN_VENTANA.includes(u.modo as EscenaSinVentana))) return null;
  const valores: Record<string, string> = {};
  for (const [k, v] of Object.entries((u.valores ?? {}) as Record<string, unknown>)) if (typeof v === "string") valores[k] = v;
  return { modo: u.modo, valores };
}

export async function ejecutarModo(u: Utileria, app: Aplicacion, entorno: Entorno = entornoReal): Promise<Resultado> {
  const ejecutor = EJECUTORES[u.modo];
  if (!ejecutor) {
    try {
      const r = await correrEscenaSinVentana(u.modo as EscenaSinVentana, {
        ponerCasillas: (w, cs) => reiniciarCasillas(w).push(...cs),
        cargarDia: () => (globalThis as { __sfmapDia?: { cargarUnaVez(): Promise<unknown> } }).__sfmapDia?.cargarUnaVez() ?? Promise.resolve(),
      });
      return { codigo: r.codigo, lineas: [], errores: r.lineas };
    } catch (e) {
      return { codigo: 1, lineas: [`${u.modo.toUpperCase().replace(/-/g, "_")}_ERROR ${mensaje(e)}`], errores: [] };
    }
  }
  try {
    const r = await ejecutor(u.valores, entorno, app);
    return { codigo: r.lineas.some((l) => /_ERROR\b/.test(l)) ? 1 : 0, ...r };
  } catch (e) {
    return { codigo: 1, lineas: [`${u.modo.toUpperCase().replace(/-/g, "_")}_ERROR ${mensaje(e)}`], errores: [] };
  }
}

export async function correrUtileria(u: Utileria, app: Aplicacion): Promise<void> {
  await terminar(await ejecutarModo(u, app));
}
