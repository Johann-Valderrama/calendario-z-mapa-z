import catalogo from "./herramientas.json";
import { ErrorApi, invalido } from "./errores";

interface Propiedad {
  type: "string" | "integer" | "boolean" | "array";
  enum?: string[];
  minLength?: number;
  maxLength?: number;
  minimum?: number;
  maximum?: number;
}

interface Herramienta {
  nombre: string;
  parametros: { properties: Record<string, Propiedad>; required: string[] };
}

const POR_NOMBRE = new Map((catalogo.herramientas as unknown as Herramienta[]).map((h) => [h.nombre, h]));

export const VERSION_CONTRATO = catalogo.version_contrato;

function esperado(p: Propiedad): string {
  if (p.enum) return `uno de ${p.enum.map((x) => `"${x}"`).join(", ")}`;
  if (p.type === "integer") return `un entero${p.minimum !== undefined ? ` de ${p.minimum} a ${p.maximum}` : ""}`;
  if (p.type === "boolean") return "true o false";
  if (p.type === "array") return "una lista de textos";
  return p.minLength !== undefined ? `un texto de ${p.minLength} a ${p.maxLength ?? "N"} caracteres` : "un texto";
}

function valido(p: Propiedad, v: unknown): boolean {
  if (p.type === "boolean") return typeof v === "boolean";
  if (p.type === "integer") return Number.isInteger(v) && (p.minimum === undefined || (v as number) >= p.minimum) && (p.maximum === undefined || (v as number) <= p.maximum);
  if (p.type === "array") return Array.isArray(v) && v.every((x) => typeof x === "string");
  if (typeof v !== "string") return false;
  const largo = Array.from(v).length;
  if (p.minLength !== undefined && largo < p.minLength) return false;
  if (p.maxLength !== undefined && largo > p.maxLength) return false;
  return !p.enum || p.enum.includes(v);
}

export function validar(nombre: string, args: Record<string, unknown>): void {
  const h = POR_NOMBRE.get(nombre);
  if (!h) throw new ErrorApi("PARAMETRO_DESCONOCIDO", `La herramienta ${nombre} no existe.`, "Usa una de las herramientas de tools/list.");
  const props = h.parametros.properties;
  for (const k of Object.keys(args)) {
    if (!(k in props)) {
      const validos = Object.keys(props);
      throw new ErrorApi("PARAMETRO_DESCONOCIDO", `${nombre} no tiene el parámetro ${k}.`,
        `Quita ${k}. Los parámetros válidos son: ${validos.join(", ") || "ninguno"}.`, { parametro: k, validos });
    }
  }
  for (const k of h.parametros.required) if (args[k] === undefined) throw invalido(k, null, `obligatorio: ${esperado(props[k])}`);
  for (const [k, v] of Object.entries(args)) if (!valido(props[k], v)) throw invalido(k, v, esperado(props[k]));
}
