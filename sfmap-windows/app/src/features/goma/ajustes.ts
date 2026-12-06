import { AJUSTES_INICIALES, GROSORES_GOMA, type AjustesGoma, type Alcance } from "./regla";

const CLAVE_GROSOR = "sfmap.goma.grosor", CLAVE_ALCANCE = "sfmap.goma.alcance";

function leer(): AjustesGoma {
  const a = { ...AJUSTES_INICIALES };
  try {
    const g = Number(globalThis.localStorage?.getItem(CLAVE_GROSOR));
    if (Number.isFinite(g) && g > 0) a.grosor = g;
    const c = globalThis.localStorage?.getItem(CLAVE_ALCANCE);
    if (c === "tinta" || c === "todo") a.alcance = c as Alcance;
  } catch { }
  return a;
}

let actual: AjustesGoma | null = null;
const oyentes = new Set<(a: AjustesGoma) => void>();

export function ajustesGoma(): AjustesGoma {
  return (actual ??= leer());
}

export function ponerGoma(cambio: Partial<AjustesGoma>): AjustesGoma {
  const a = { ...ajustesGoma(), ...cambio };
  if (!(a.grosor > 0)) a.grosor = AJUSTES_INICIALES.grosor;
  actual = a;
  try {
    globalThis.localStorage?.setItem(CLAVE_GROSOR, String(a.grosor));
    globalThis.localStorage?.setItem(CLAVE_ALCANCE, a.alcance);
  } catch { }
  for (const f of oyentes) f(a);
  return a;
}

export function alCambiarGoma(f: (a: AjustesGoma) => void): () => void {
  oyentes.add(f);
  return () => oyentes.delete(f);
}

export const textoGoma = (a: AjustesGoma) => `Goma · ${Math.trunc(a.grosor)} · ${a.alcance}`;
export { GROSORES_GOMA };
