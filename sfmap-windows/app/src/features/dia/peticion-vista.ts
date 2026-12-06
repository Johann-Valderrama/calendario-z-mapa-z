export const VIGENCIA_SEGUNDOS = 10;

const SEGUNDOS_ANTES_DE_2001 = 978_307_200;

const aReferencia = (d: Date): number => d.getTime() / 1000 - SEGUNDOS_ANTES_DE_2001;

export function crearPeticion(vista: string, ahora: Date): string {
  return JSON.stringify({ vista, cuando: aReferencia(ahora) });
}

export function vistaVigente(texto: string | null, ahora: Date): string | null {
  if (texto === null) return null;
  let p: unknown;
  try {
    p = JSON.parse(texto);
  } catch {
    return null;
  }
  if (typeof p !== "object" || p === null || Array.isArray(p)) return null;
  const { vista, cuando } = p as { vista?: unknown; cuando?: unknown };
  if (typeof vista !== "string" || typeof cuando !== "number") return null;
  const edad = aReferencia(ahora) - cuando;
  return edad < VIGENCIA_SEGUNDOS && edad > -VIGENCIA_SEGUNDOS ? vista : null;
}

export function vistaDeWidget(tipo: string): string | null {
  switch (tipo) {
    case "calendario": return "week";
    case "monk": return "monkMode";
    case "tareas": return "tasks";
    default: return null;
  }
}
