import catalogo from "./herramientas.json";
import { desconocido, invalido, type ErrorApi, type Herramienta } from "./errores";

type Esquema = Record<string, unknown> & {
  type?: string; properties?: Record<string, Esquema>; required?: string[]; additionalProperties?: boolean;
  enum?: unknown[]; const?: unknown; minimum?: number; maximum?: number; exclusiveMinimum?: number;
  minLength?: number; maxLength?: number; minItems?: number; maxItems?: number; items?: Esquema; oneOf?: Esquema[]; $ref?: string;
};

interface DefHerramienta { nombre: string; alcance: string; lleva_clave: boolean; parametros: Esquema }

export const HERRAMIENTAS = catalogo.herramientas as unknown as DefHerramienta[];
export const VERSION_CONTRATO = catalogo.version_contrato;

export const esHerramienta = (n: unknown): n is Herramienta => HERRAMIENTAS.some((h) => h.nombre === n);

const largo = (s: string) => [...s].length;

function esperado(e: Esquema): string {
  if (e.enum) return `uno de ${e.enum.map((v) => JSON.stringify(v)).join(", ")}`;
  if (e.const !== undefined) return JSON.stringify(e.const);
  switch (e.type) {
    case "number": case "integer": {
      const base = e.type === "integer" ? "un entero" : "un número";
      if (e.minimum !== undefined && e.maximum !== undefined) return `${base} de ${String(e.minimum).replace(".", ",")} a ${String(e.maximum).replace(".", ",")}`;
      if (e.minimum !== undefined) return `${base} de al menos ${e.minimum}`;
      if (e.exclusiveMinimum !== undefined) return `${base} mayor que ${e.exclusiveMinimum}`;
      return base;
    }
    case "string": return e.minLength || e.maxLength ? `un texto de ${e.minLength ?? 0} a ${e.maxLength ?? "∞"} caracteres` : "un texto";
    case "boolean": return "true o false";
    case "array": return `una lista de ${e.minItems ?? 0} a ${e.maxItems ?? "∞"} elementos`;
    case "object": return "un objeto";
    default: return "un valor válido";
  }
}

class Validador {
  constructor(private h: Herramienta, private raiz: Esquema) {}

  private resolver(e: Esquema): Esquema {
    if (!e.$ref) return e;
    const nombre = e.$ref.replace("#/$defs/", "");
    return ((this.raiz.$defs as Record<string, Esquema>) ?? {})[nombre] ?? {};
  }

  revisar(v: unknown, e0: Esquema, campo: string): ErrorApi | null {
    const e = this.resolver(e0);
    if (e.oneOf) return this.revisarVariante(v, e.oneOf, campo);
    const mal = () => invalido(this.h, campo, v, esperado(e));
    if (e.const !== undefined && v !== e.const) return mal();
    if (e.enum && !e.enum.includes(v)) return mal();
    switch (e.type) {
      case "string":
        if (typeof v !== "string") return mal();
        if ((e.minLength !== undefined && largo(v) < e.minLength) || (e.maxLength !== undefined && largo(v) > e.maxLength)) return mal();
        return null;
      case "number": case "integer":
        if (typeof v !== "number" || !Number.isFinite(v) || (e.type === "integer" && !Number.isInteger(v))) return mal();
        if ((e.minimum !== undefined && v < e.minimum) || (e.maximum !== undefined && v > e.maximum)
          || (e.exclusiveMinimum !== undefined && v <= e.exclusiveMinimum)) return mal();
        return null;
      case "boolean":
        return typeof v === "boolean" ? null : mal();
      case "array": {
        if (!Array.isArray(v)) return mal();
        if ((e.minItems !== undefined && v.length < e.minItems) || (e.maxItems !== undefined && v.length > e.maxItems)) return mal();
        if (e.items) for (let i = 0; i < v.length; i++) {
          const r = this.revisar(v[i], e.items, `${campo}[${i}]`);
          if (r) return r;
        }
        return null;
      }
      case "object":
        return this.revisarObjeto(v, e, campo);
      default:
        return null;
    }
  }

  private revisarObjeto(v: unknown, e: Esquema, campo: string): ErrorApi | null {
    if (typeof v !== "object" || v === null || Array.isArray(v)) return invalido(this.h, campo || "argumentos", v, "un objeto");
    const props = e.properties ?? {};
    const o = v as Record<string, unknown>;
    const pre = campo ? `${campo}.` : "";
    if (e.additionalProperties === false) {
      for (const k of Object.keys(o)) if (!(k in props)) return desconocido(this.h, pre + k, Object.keys(props).map((p) => pre + p));
    }
    for (const r of e.required ?? []) if (o[r] === undefined) return invalido(this.h, pre + r, undefined, esperado(this.resolver(props[r] ?? {})));
    for (const [k, sub] of Object.entries(props)) {
      if (o[k] === undefined) continue;
      const r = this.revisar(o[k], sub, pre + k);
      if (r) return r;
    }
    return null;
  }

  private revisarVariante(v: unknown, variantes: Esquema[], campo: string): ErrorApi | null {
    const tipos = variantes.map((x) => x.properties?.tipo?.const as string);
    if (typeof v !== "object" || v === null || Array.isArray(v)) return invalido(this.h, campo, v, "un objeto con `tipo`");
    const tipo = (v as Record<string, unknown>).tipo;
    const i = tipos.indexOf(tipo as string);
    if (i < 0) return invalido(this.h, `${campo}.tipo`, tipo, `uno de ${tipos.map((t) => JSON.stringify(t)).join(", ")}`);
    return this.revisarObjeto(v, variantes[i], campo);
  }
}

export function validar(h: Herramienta, args: unknown): ErrorApi | null {
  const def = HERRAMIENTAS.find((x) => x.nombre === h);
  if (!def) return null;
  return new Validador(h, def.parametros).revisar(args ?? {}, def.parametros, "");
}
