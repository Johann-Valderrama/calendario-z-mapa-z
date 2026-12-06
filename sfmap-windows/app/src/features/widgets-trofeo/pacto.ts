import type { DateKit } from "../dia";

export interface FechaPacto { y: number; mo: number; d: number }

export interface Pacto {
  meta: number;
  base: number;
  limite: FechaPacto;
  trofeo: string;
  gatillo: string;
  frases: readonly [string, string];
}

export const PACTO_EJEMPLO: Pacto = {
  meta: 10_000,
  base: 0,
  limite: { y: 2026, mo: 12, d: 31 },
  trofeo: "Tu siguiente meta · ejemplo",
  gatillo: "Configura tu objetivo y fecha",
  frases: ["Si no se pega el número, no hay máquina. No se re-litiga.", "El delta lo genera el negocio; jamás los ahorros."],
};

export const finDelPacto = (p: Pacto, kit: DateKit): Date => kit.fecha(p.limite.y, p.limite.mo, p.limite.d);

export function diasRestantes(p: Pacto, kit: DateKit, hoy: Date): number {
  return Math.round((kit.startOfDay(finDelPacto(p, kit)).getTime() - kit.startOfDay(hoy).getTime()) / 86_400_000);
}

export const avance = (p: Pacto, mrr: number): number => Math.max(0, Math.min(1, (mrr - p.base) / (p.meta - p.base)));
