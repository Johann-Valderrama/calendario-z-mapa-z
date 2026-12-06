import { COLOR_ACENTO, COLOR_PRIORIDAD } from "./paleta";

const WS = /^[\t\p{Zs}]+|[\t\p{Zs}]+$/gu;

function escanearHex(s: string): number {
  const m = /^(?:0[xX])?([0-9a-fA-F]*)/.exec(s);
  return m && m[1] ? parseInt(m[1], 16) : 0;
}

function limpiar(hex: string): string {
  const s = hex.replace(WS, "");
  return s.startsWith("#") ? s.slice(1) : s;
}

function canales(hex: string): { r: number; g: number; b: number } {
  const s = limpiar(hex);
  if ([...s].length !== 6) return { r: 0.5, g: 0.5, b: 0.5 };
  const v = escanearHex(s);
  return { r: ((v >> 16) & 0xff) / 255, g: ((v >> 8) & 0xff) / 255, b: (v & 0xff) / 255 };
}

const aHex = (r: number, g: number, b: number): string =>
  "#" + [r, g, b].map((c) => Math.round(Math.min(1, Math.max(0, c)) * 255).toString(16).padStart(2, "0")).join("");

export function colorDeHex(hex: string): string {
  const c = canales(hex);
  return aHex(c.r, c.g, c.b);
}

export function colorTituloEvento(hex: string, oscuro: boolean): string {
  if ([...limpiar(hex)].length !== 6) return oscuro ? "#f7f8f8" : "#1c1c22";
  const { r, g, b } = canales(hex);
  if (oscuro) {
    const t = 0.55;
    return aHex(r + (1 - r) * t, g + (1 - g) * t, b + (1 - b) * t);
  }
  const t = 0.42;
  return aHex(r * (1 - t), g * (1 - t), b * (1 - t));
}

export function colorPrioridad(apiPriority: number): string {
  return COLOR_PRIORIDAD[apiPriority as 4 | 3 | 2] ?? COLOR_ACENTO;
}
