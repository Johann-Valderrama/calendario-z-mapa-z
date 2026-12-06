export type Horizonte = "hoy" | "manana" | "semana" | "mes" | "todas";

export const HORIZONTES: readonly Horizonte[] = ["hoy", "manana", "semana", "mes", "todas"];

const ROTULOS: Record<Horizonte, string> = { hoy: "Hoy", manana: "Mañana", semana: "7 días", mes: "Mes", todas: "Todas" };
const DIAS: Record<Horizonte, number | null> = { hoy: 0, manana: 1, semana: 7, mes: 30, todas: null };

export const rotuloHorizonte = (h: Horizonte): string => ROTULOS[h];
export const diasHorizonte = (h: Horizonte): number | null => DIAS[h];

export interface FiltroTareas {
  frentes: ReadonlySet<string>;
  prioridades: ReadonlySet<number>;
  etiquetas: ReadonlySet<string>;
  horizonte: Horizonte;
}

export const filtroVacio = (): FiltroTareas => ({ frentes: new Set(), prioridades: new Set(), etiquetas: new Set(), horizonte: "todas" });

export const estaVacio = (f: FiltroTareas): boolean =>
  f.frentes.size === 0 && f.prioridades.size === 0 && f.etiquetas.size === 0 && f.horizonte === "todas";

export const ejesActivos = (f: FiltroTareas): number =>
  (f.frentes.size === 0 ? 0 : 1) + (f.prioridades.size === 0 ? 0 : 1) + (f.etiquetas.size === 0 ? 0 : 1) + (f.horizonte === "todas" ? 0 : 1);

export interface TareaParaFiltro {
  frente?: string | null;
  prioridad: number;
  etiquetas?: readonly string[];
  dia?: string | null;
}

const ISO = /^\s*(\d+)[-/](\d+)[-/](\d+)\s*$/;

const fechaUtc = (y: number, mo: number, d: number): Date => {
  const f = new Date(0);
  f.setUTCFullYear(y, mo - 1, d);
  return f;
};

export function masDias(iso: string, n: number): string {
  const m = ISO.exec(iso);
  if (!m) return iso;
  const [y, mo, d] = [m[1], m[2], m[3]].map(Number);
  if (mo < 1 || mo > 12 || d < 1) return iso;
  const base = fechaUtc(y, mo, d);
  if (Number.isNaN(base.getTime()) || base.getUTCMonth() !== mo - 1) return iso;
  const s = fechaUtc(y, mo, d + n);
  if (Number.isNaN(s.getTime())) return iso;
  const anio = s.getUTCFullYear();
  return `${String(anio > 0 ? anio : 1 - anio).padStart(4, "0")}-${String(s.getUTCMonth() + 1).padStart(2, "0")}-${String(s.getUTCDate()).padStart(2, "0")}`;
}

export function deja(f: FiltroTareas, t: TareaParaFiltro, hoy: string): boolean {
  if (f.frentes.size > 0 && !(t.frente != null && f.frentes.has(t.frente))) return false;
  if (f.prioridades.size > 0 && !f.prioridades.has(t.prioridad)) return false;
  if (f.etiquetas.size > 0 && !(t.etiquetas ?? []).some((e) => f.etiquetas.has(e))) return false;
  const n = DIAS[f.horizonte];
  if (n !== null) {
    const d = t.dia;
    if (d == null) return false;
    if (d < hoy) return true;
    if (!(d <= masDias(hoy, n))) return false;
  }
  return true;
}

const sonTextos = (v: unknown): v is string[] => Array.isArray(v) && v.every((x) => typeof x === "string");
const sonEnteros = (v: unknown): v is number[] => Array.isArray(v) && v.every((x) => typeof x === "number" && Number.isInteger(x));

export function cargarFiltro(texto: string | null): FiltroTareas {
  if (texto === null) return filtroVacio();
  let p: unknown;
  try {
    p = JSON.parse(texto.replace(/^﻿/, ""));
  } catch {
    return filtroVacio();
  }
  if (typeof p !== "object" || p === null || Array.isArray(p)) return filtroVacio();
  const { frentes, prioridades, etiquetas, horizonte } = p as Record<string, unknown>;
  if (!sonTextos(frentes) || !sonEnteros(prioridades) || !sonTextos(etiquetas)) return filtroVacio();
  if (typeof horizonte !== "string" || !HORIZONTES.includes(horizonte as Horizonte)) return filtroVacio();
  return { frentes: new Set(frentes), prioridades: new Set(prioridades), etiquetas: new Set(etiquetas), horizonte: horizonte as Horizonte };
}

export const PRIORIDADES = [1, 2, 3, 4] as const;
export const rotuloPrioridad = (p: number): string => `p${p}`;
export const prioridadDelApi = (crudo: number): number => 5 - crudo;
