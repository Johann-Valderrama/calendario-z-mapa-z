
export type Json = null | boolean | number | string | Json[] | JsonObjeto;
export interface JsonObjeto {
  [k: string]: Json;
}

export function esObjeto(v: unknown): v is JsonObjeto {
  return typeof v === "object" && v !== null && !Array.isArray(v);
}

const NUMERO_EN_TEXTO = /^[+-]?(\d+\.?\d*|\.\d+)([eE][+-]?\d+)?$/;
const ESPECIALES: Record<string, number> = {
  inf: Infinity, infinity: Infinity, nan: NaN,
};

export function num(v: Json | undefined): number | undefined {
  if (typeof v === "number") return v;
  if (typeof v === "string") {
    if (NUMERO_EN_TEXTO.test(v)) return Number(v);
    const s = v.replace(/^[+-]/, "").toLowerCase();
    if (s in ESPECIALES) return v.startsWith("-") ? -ESPECIALES[s] : ESPECIALES[s];
  }
  return undefined;
}

export const texto = (v: Json | undefined): string | undefined =>
  typeof v === "string" ? v : undefined;
export const bool = (v: Json | undefined): boolean | undefined =>
  typeof v === "boolean" ? v : undefined;
export const lista = (v: Json | undefined): Json[] | undefined =>
  Array.isArray(v) ? v : undefined;
export const objeto = (v: Json | undefined): JsonObjeto | undefined =>
  esObjeto(v) ? v : undefined;

export function con(o: JsonObjeto, parche: Record<string, Json | undefined>): JsonObjeto {
  const r: JsonObjeto = { ...o };
  for (const [k, v] of Object.entries(parche)) {
    if (v === undefined) delete r[k];
    else r[k] = v;
  }
  return r;
}

export function serializarJson(v: Json, ruta = "$"): string {
  if (v === null) return "null";
  switch (typeof v) {
    case "boolean":
      return v ? "true" : "false";
    case "number":
      if (!Number.isFinite(v)) {
        throw new Error(`Numero no finito en ${ruta}: JSON no lo admite. Corrige el valor antes de guardar.`);
      }
      return JSON.stringify(v);
    case "string":
      return JSON.stringify(v);
  }
  if (Array.isArray(v)) return "[" + v.map((x, i) => serializarJson(x, `${ruta}[${i}]`)).join(",") + "]";
  const claves = Object.keys(v).sort();
  return "{" + claves.map((k) => JSON.stringify(k) + ":" + serializarJson(v[k], `${ruta}.${k}`)).join(",") + "}";
}
