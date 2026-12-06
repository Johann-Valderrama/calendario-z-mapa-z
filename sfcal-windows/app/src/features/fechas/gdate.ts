import { aInstante, diasDelMes, partes } from "./zona";


const RFC3339 = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2}):(\d{2})(?:\.(\d+))?(?:([Zz])|([+-])(\d{2}):?(\d{2}))$/;
const SOLO_DIA = /^(\d{4})-(\d{2})-(\d{2})$/;

function diaValido(y: number, mo: number, d: number): boolean {
  return mo >= 1 && mo <= 12 && d >= 1 && d <= diasDelMes(y, mo);
}

export function parse(s: string, zona: string): Date | null {
  const m = RFC3339.exec(s);
  if (m) {
    const [y, mo, d, h, mi, seg] = [m[1], m[2], m[3], m[4], m[5], m[6]].map(Number);
    if (!diaValido(y, mo, d) || h > 23 || mi > 59 || seg > 59) return null;
    let desfaseSeg = 0;
    if (m[9]) {
      const oh = Number(m[10]), om = Number(m[11]);
      if (oh > 23 || om > 59) return null;
      desfaseSeg = (m[9] === "-" ? -1 : 1) * (oh * 3600 + om * 60);
    }
    const frac = m[7] ? Math.floor(Number(`0.${m[7]}`) * 1000) : 0;
    return new Date(Date.UTC(y, mo - 1, d, h, mi, seg) - desfaseSeg * 1000 + frac);
  }
  const dia = SOLO_DIA.exec(s);
  if (dia) {
    const [y, mo, d] = [dia[1], dia[2], dia[3]].map(Number);
    if (!diaValido(y, mo, d)) return null;
    const t = aInstante(y, mo, d, 0, 0, 0, zona);
    const p = partes(t, zona);
    return p.y === y && p.mo === mo && p.d === d && p.h === 0 ? new Date(t) : null;
  }
  return null;
}

export function format(d: Date): string {
  return new Date(Math.floor(d.getTime() / 1000) * 1000).toISOString().replace(".000Z", "Z");
}

export function formatDay(d: Date, zona: string): string {
  const p = partes(d.getTime(), zona);
  return `${String(p.y).padStart(4, "0")}-${String(p.mo).padStart(2, "0")}-${String(p.d).padStart(2, "0")}`;
}

export const GDate = { parse, format, formatDay };
