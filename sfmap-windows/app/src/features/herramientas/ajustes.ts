export interface AjustesTinta { color: string | null; grosor: number }

export const GROSORES_TINTA: readonly number[] = [1, 2, 3, 4, 6, 9, 13, 18, 26];
export const TINTAS: readonly (string | null)[] = [
  null, "#8C27F1", "#dc2626", "#ea580c", "#d97706", "#16a34a", "#0d9488", "#2563eb", "#7c3aed", "#db2777", "#78716c", "#ffffff",
];
export const AMBITO_TINTA = "lapiz";

let actual: AjustesTinta = { color: null, grosor: 4 };
const oyentes = new Set<(a: AjustesTinta) => void>();

export const ajustesTinta = (): AjustesTinta => actual;

export function ponerTinta(cambio: Partial<AjustesTinta>): AjustesTinta {
  actual = { ...actual, ...cambio };
  for (const f of oyentes) f(actual);
  return actual;
}
export function alCambiarTinta(f: (a: AjustesTinta) => void): () => void {
  oyentes.add(f);
  return () => oyentes.delete(f);
}

export function grosorTintaAjustado(actualG: number, pasos: number): number {
  if (pasos === 0) return actualG;
  let i = 0, mejor = Infinity;
  GROSORES_TINTA.forEach((g, k) => { const d = Math.abs(g - actualG); if (d < mejor) { mejor = d; i = k; } });
  return GROSORES_TINTA[Math.max(0, Math.min(GROSORES_TINTA.length - 1, i + pasos))];
}
