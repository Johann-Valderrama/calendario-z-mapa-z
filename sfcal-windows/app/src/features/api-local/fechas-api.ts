import { crearDateKit, GDate, type DateKit } from "../fechas";
import { fechaInvalida } from "./errores";

const DIA = /^(\d{4})-(\d{2})-(\d{2})$/;
const CON_DESFASE = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(:\d{2}(\.\d+)?)?(Z|[+-]\d{2}:\d{2})$/i;
const INGENUA = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})(?::(\d{2}))?$/;

export function esDia(s: string): boolean {
  const m = DIA.exec(s);
  if (!m) return false;
  const d = new Date(Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3])));
  return d.getUTCFullYear() === Number(m[1]) && d.getUTCMonth() === Number(m[2]) - 1 && d.getUTCDate() === Number(m[3]);
}

export function zonaValida(zona: string): boolean {
  try {
    new Intl.DateTimeFormat("en-US", { timeZone: zona });
    return true;
  } catch {
    return false;
  }
}

export function dia(s: string, campo: string, kit: DateKit): Date {
  if (!esDia(s)) throw fechaInvalida(campo, "AAAA-MM-DD");
  const [y, mo, d] = s.split("-").map(Number);
  return kit.fecha(y, mo, d);
}

export function instante(s: string, campo: string, zona?: string): Date {
  if (CON_DESFASE.test(s)) {
    const ms = Date.parse(s);
    if (!Number.isNaN(ms)) return new Date(ms);
  }
  const m = INGENUA.exec(s);
  if (m && esDia(s.slice(0, 10))) {
    if (zona === undefined) throw fechaInvalida(campo, "RFC 3339 con desfase (2026-12-09T10:00:00-05:00), o sin desfase más el campo zona");
    if (!zonaValida(zona)) throw fechaInvalida("zona", "una zona IANA, p. ej. America/Bogota");
    const [, y, mo, d, h, mi, se] = m;
    return crearDateKit(zona).fecha(Number(y), Number(mo), Number(d), Number(h), Number(mi), Number(se ?? 0));
  }
  throw fechaInvalida(campo, "RFC 3339 con desfase (2026-12-09T10:00:00-05:00), o sin desfase más el campo zona");
}

function desfaseMin(d: Date, zona: string): number {
  const n = new Intl.DateTimeFormat("en-US", { timeZone: zona, timeZoneName: "longOffset" }).formatToParts(d).find((x) => x.type === "timeZoneName")?.value ?? "GMT";
  const m = /GMT([+-])(\d{2}):(\d{2})/.exec(n);
  return m ? (m[1] === "-" ? -1 : 1) * (Number(m[2]) * 60 + Number(m[3])) : 0;
}

export function rfc(d: Date, zona: string): string {
  const off = desfaseMin(d, zona);
  const local = new Date(d.getTime() + off * 60_000).toISOString().slice(0, 19);
  if (off === 0) return `${local}Z`;
  const a = Math.abs(off);
  return `${local}${off < 0 ? "-" : "+"}${String(Math.floor(a / 60)).padStart(2, "0")}:${String(a % 60).padStart(2, "0")}`;
}

export const diaTexto = (d: Date, zona: string): string => GDate.formatDay(d, zona);
