export interface Utileria { modo: string; valores: Record<string, string> }

export interface LineaComandos {
  lateral: boolean;
  centrar: string | null;
  vista: "mes" | "semana" | "cuatro" | "dia" | null;
  ventana: "semana" | "mes" | "trimestre" | null;
  utileria: Utileria | null;
}

const VISTAS = ["mes", "semana", "cuatro", "dia"] as const;
const VENTANAS = ["semana", "mes", "trimestre"] as const;

const texto = (v: unknown): string | null => (typeof v === "string" && v !== "" ? v : null);
const entre = <T extends string>(v: unknown, validos: readonly T[]): T | null => validos.find((x) => x === v) ?? null;

function utileria(crudo: unknown): Utileria | null {
  if (!crudo || typeof crudo !== "object") return null;
  const u = crudo as { modo?: unknown; valores?: unknown };
  const modo = texto(u.modo);
  if (!modo || !u.valores || typeof u.valores !== "object") return null;
  const valores: Record<string, string> = {};
  for (const [k, v] of Object.entries(u.valores)) if (typeof v === "string") valores[k] = v;
  return { modo, valores };
}

export function leerLineaComandos(crudo: unknown = (globalThis as { __sfmapArgs?: unknown }).__sfmapArgs): LineaComandos {
  const a = crudo && typeof crudo === "object" ? (crudo as Record<string, unknown>) : {};
  return {
    lateral: a.lateral === true,
    centrar: texto(a.centrar),
    vista: entre(a.vista, VISTAS),
    ventana: entre(a.ventana, VENTANAS),
    utileria: utileria(a.utileria),
  };
}
