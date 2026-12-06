export interface Region { id: string; spec: unknown; version: number }

export interface Resultado { agregados: number; actualizados: number; quitados: number; fijados: number }

export interface RespuestaCruda { status: number; cuerpo: string }

export const VARIABLE_TOKEN = "SFMAP_COMPILADOR_TOKEN";
export const VARIABLE_BASE = "SFMAP_CANVAS_URL";

export class ErrorCompilador extends Error {}

type Obj = Record<string, unknown>;

const campo = (v: unknown, k: string): unknown =>
  v !== null && typeof v === "object" && !Array.isArray(v) ? (v as Obj)[k] : undefined;

const NUMERO = /^[+-]?(\d+\.?\d*|\.\d+)([eE][+-]?\d+)?$/;

function num(v: unknown): number | undefined {
  if (typeof v === "number") return v;
  if (typeof v === "string" && NUMERO.test(v)) return Number(v);
  return undefined;
}

export function regionesDe(pageElements: unknown): Region[] {
  const rs = campo(pageElements, "regions");
  if (!Array.isArray(rs)) return [];
  const fuera: Region[] = [];
  for (const r of rs) {
    const id = campo(r, "id");
    const spec = campo(r, "spec");
    if (typeof id !== "string" || spec === undefined) continue;
    fuera.push({ id, spec, version: num(campo(r, "version")) ?? 0 });
  }
  return fuera;
}

export const rutaRegion = (paginaId: string): string => `/api/canvas/pages/${paginaId}/region`;

export const cuerpoRecompilar = (region: Region, tema: string): string =>
  JSON.stringify({ spec: region.spec, regionId: region.id, theme: tema });

type Segmentador = new (l?: string, o?: object) => { segment(s: string): Iterable<{ segment: string }> };

export function primerosGrafemas(s: string, n: number): string {
  const Segmenter = (Intl as unknown as { Segmenter: Segmentador }).Segmenter;
  return [...new Segmenter(undefined, { granularity: "grapheme" }).segment(s)].slice(0, n).map((x) => x.segment).join("");
}

export function leerRespuesta(r: RespuestaCruda): Resultado {
  if (r.status < 200 || r.status >= 300) {
    throw new ErrorCompilador(`el compilador devolvió ${r.status}: ${primerosGrafemas(r.cuerpo, 180)}`);
  }
  let j: unknown;
  try { j = JSON.parse(r.cuerpo); } catch { throw new ErrorCompilador("No se han podido leer los datos porque no tienen el formato correcto."); }
  if (campo(j, "ok") !== true) {
    const e = campo(j, "error");
    throw new ErrorCompilador(typeof e === "string" ? e : "el compilador rechazó la petición");
  }
  const d = campo(j, "diff") !== undefined ? campo(j, "diff") : campo(j, "resumen") !== undefined ? campo(j, "resumen") : {};
  const cifra = (en: string, es: string) => Math.trunc(num(campo(d, en)) ?? num(campo(d, es)) ?? 0);
  return {
    agregados: cifra("added", "agregados"),
    actualizados: cifra("updated", "actualizados"),
    quitados: cifra("removed", "quitados"),
    fijados: cifra("pinned", "fijados"),
  };
}

export const mensajeResultado = (r: Resultado): string =>
  `recompilado · +${r.agregados} ~${r.actualizados} −${r.quitados}` + (r.fijados > 0 ? ` · ${r.fijados} fijados intactos` : "");

export function avisoSinToken(rotuloEnv: string): string {
  return `falta el token del servicio de compilación: escribe ${VARIABLE_TOKEN}=<token> en ${rotuloEnv} y vuelve a abrir Mapa Z`;
}

export function avisoNoResponde(base: string): string {
  return `el servicio de compilación no responde en ${base}: arranca ahí el servicio de compilación externo (no incluido) `
    + `o define ${VARIABLE_BASE} con su dirección y vuelve a abrir Mapa Z`;
}
