import {
  COLOR_ACENTO, COLOR_PRIORIDAD, FUENTE_MONO, FUENTE_SISTEMA, paletaDe, SOBRE_ACENTO, SOBRE_ORO, sombraOverlay, velo,
  type Paleta,
} from "./paleta";

const KEBAB: Record<keyof Paleta, string> = {
  bg: "bg", surface: "surface", card: "card", border: "border", borderTop: "border-top", grid: "grid",
  textPrimary: "text-primary", textSecondary: "text-secondary", textMuted: "text-muted",
  accent: "accent", gold: "gold", ok: "ok", bad: "bad",
};

export function variablesDeTema(oscuro: boolean): Record<string, string> {
  const p = paletaDe(oscuro);
  const v: Record<string, string> = {};
  for (const k of Object.keys(KEBAB) as (keyof Paleta)[]) v[`--sf-${KEBAB[k]}`] = p[k];
  v["--sf-on-accent"] = SOBRE_ACENTO;
  v["--sf-on-gold"] = SOBRE_ORO;
  v["--sf-prio-4"] = COLOR_PRIORIDAD[4];
  v["--sf-prio-3"] = COLOR_PRIORIDAD[3];
  v["--sf-prio-2"] = COLOR_PRIORIDAD[2];
  v["--sf-prio-1"] = COLOR_ACENTO;
  v["--sf-velo"] = velo(oscuro);
  v["--sf-sombra-overlay"] = sombraOverlay(oscuro);
  v["--sf-font"] = FUENTE_SISTEMA;
  v["--sf-font-mono"] = FUENTE_MONO;
  return v;
}

export interface RaizTema {
  style: { setProperty(nombre: string, valor: string): void; colorScheme: string };
  dataset: Record<string, string | undefined>;
}

export function aplicarTema(raiz: RaizTema, oscuro: boolean): void {
  for (const [nombre, valor] of Object.entries(variablesDeTema(oscuro))) raiz.style.setProperty(nombre, valor);
  raiz.dataset.tema = oscuro ? "oscuro" : "claro";
  raiz.style.colorScheme = oscuro ? "dark" : "light";
}
