import type { DateKit } from "../fechas";
import { GDate } from "../fechas";

export interface FechaTodoist {
  fecha: Date;
  hasTime: boolean;
}

const INGENUA = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2}):(\d{2})$/;

export function parseDue(raw: string, kit: DateKit): FechaTodoist | null {
  if (raw.includes("T")) {
    const rfc = GDate.parse(raw, kit.zona);
    if (rfc) return { fecha: rfc, hasTime: true };
    const m = INGENUA.exec(raw);
    if (!m) return null;
    const [y, mo, d, h, mi, s] = m.slice(1).map(Number);
    if (h > 23 || mi > 59 || s > 59) return null;
    const f = kit.fecha(y, mo, d, h, mi, s);
    const c = kit.componentes(f);
    if (c.year !== y || c.month !== mo || c.day !== d || c.hour !== h || c.minute !== mi || c.second !== s) return null;
    return { fecha: f, hasTime: true };
  }
  const dia = GDate.parse(raw, kit.zona);
  return dia ? { fecha: dia, hasTime: false } : null;
}

const dos = (n: number) => String(n).padStart(2, "0");

export function formatoIngenuo(d: Date, kit: DateKit): string {
  const c = kit.componentes(d);
  return `${String(c.year).padStart(4, "0")}-${dos(c.month)}-${dos(c.day)}T${dos(c.hour)}:${dos(c.minute)}:${dos(c.second)}`;
}

export function canon(nombre: string): string {
  return nombre
    .toLowerCase()
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/[^\p{L}\p{M}\p{N} ]/gu, "")
    .replace(/^[\t\p{Zs}]+|[\t\p{Zs}]+$/gu, "");
}
