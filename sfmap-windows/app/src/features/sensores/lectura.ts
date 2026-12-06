import { num, type Elemento, type Json, type JsonObjeto } from "../modelo";
import { DIAS, ventanaElegida } from "./ventana";

export interface Lectura {
  etiqueta: string;
  valor: string | null;
  delta: string | null;
  signo: number;
  tendencia: number[];
  pie: string | null;
  meta: string | null;
  fechas: string[];
  polaridad: number;
}

const objeto = (v: Json | undefined): JsonObjeto | undefined =>
  v !== null && typeof v === "object" && !Array.isArray(v) ? (v as JsonObjeto) : undefined;
const texto = (v: Json | undefined): string | null => (typeof v === "string" ? v : null);

export function lectura(e: Elemento): Lectura | null {
  const raw = objeto(e.sensor);
  if (!raw) return null;
  const j = objeto(objeto(raw.ventanas)?.[String(DIAS[ventanaElegida()])]) ?? raw;
  const campo = (k: string): Json | undefined => (Object.prototype.hasOwnProperty.call(j, k) ? j[k] : raw[k]);
  const n = num(j.valor);
  const v = texto(j.valor) ?? (n !== undefined ? n.toLocaleString(undefined, { maximumFractionDigits: 3 }) : null);
  const lista = (x: Json | undefined) => (Array.isArray(x) ? x : []);
  return {
    etiqueta: texto(campo("etiqueta")) ?? "",
    valor: v === null || v === "" ? null : v,
    delta: texto(j.delta),
    signo: num(j.signo) ?? 0,
    tendencia: lista(j.tendencia).map((x) => num(x)).filter((x): x is number => x !== undefined),
    pie: texto(campo("pie")),
    meta: texto(campo("meta")),
    fechas: lista(j.fechas).filter((x): x is string => typeof x === "string"),
    polaridad: num(campo("polaridad")) ?? 1,
  };
}
