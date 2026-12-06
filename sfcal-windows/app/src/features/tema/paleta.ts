
export interface Paleta {
  bg: string;
  surface: string;
  card: string;
  border: string;
  borderTop: string;
  grid: string;
  textPrimary: string;
  textSecondary: string;
  textMuted: string;
  accent: string;
  gold: string;
  ok: string;
  bad: string;
}

export const PALETA_OSCURA: Readonly<Paleta> = {
  bg: "#09090b",
  surface: "#0d0d12",
  card: "#1a1a1e",
  border: "#2c2c34",
  borderTop: "#42424c",
  grid: "#1c1c22",
  textPrimary: "#f7f8f8",
  textSecondary: "#d4d4d8",
  textMuted: "#a1a1aa",
  accent: "#8C27F1",
  gold: "#ff9101",
  ok: "#3fb27f",
  bad: "#e0484d",
};

export const PALETA_CLARA: Readonly<Paleta> = {
  bg: "#faf6ef",
  surface: "#ffffff",
  card: "#ffffff",
  border: "#e2dccf",
  borderTop: "#efe9dd",
  grid: "#ebe5d8",
  textPrimary: "#1c1c22",
  textSecondary: "#45454d",
  textMuted: "#8a8a92",
  accent: "#8C27F1",
  gold: "#cc7301",
  ok: "#2f9268",
  bad: "#c53a3f",
};

export function paletaDe(oscuro: boolean): Readonly<Paleta> {
  return oscuro ? PALETA_OSCURA : PALETA_CLARA;
}

export const COLOR_PRIORIDAD: Readonly<Record<4 | 3 | 2, string>> = {
  4: "#d1453b",
  3: "#eb8909",
  2: "#246fe0",
};
export const COLOR_ACENTO = "#8C27F1";

export const SOBRE_ACENTO = "#f7f8f8";
export const SOBRE_ORO = "#09090b";

export function sombraOverlay(oscuro: boolean): string {
  return `0 10px 30px rgba(0, 0, 0, ${oscuro ? "0.55" : "0.25"})`;
}

export function velo(oscuro: boolean): string {
  return `rgba(0, 0, 0, ${oscuro ? "0.45" : "0.25"})`;
}

export const FUENTE_SISTEMA = '"Segoe UI Variable Text", "Segoe UI", system-ui, sans-serif';
export const FUENTE_MONO = 'ui-monospace, "Cascadia Mono", Consolas, "Courier New", monospace';

export const PESO = {
  light: 300,
  regular: 400,
  medium: 500,
  semibold: 600,
  bold: 700,
  heavy: 800,
  black: 900,
} as const;
