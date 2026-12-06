export interface EscalaY {
  lo: number;
  hi: number;
  paso: number;
  marcas: number[];
}

export const fraccion = (esc: EscalaY, v: number) => (esc.hi - esc.lo < 1e-9 ? 0.5 : (v - esc.lo) / (esc.hi - esc.lo));

export function escalaY(vs: readonly number[], marcasDeseadas = 4): EscalaY {
  if (vs.length === 0) return { lo: 0, hi: 1, paso: 1, marcas: [0, 1] };
  let lo = Math.min(...vs), hi = Math.max(...vs);
  if (hi - lo < 1e-9) {
    const m = Math.max(Math.abs(lo) * 0.1, 1);
    lo -= m; hi += m;
  }
  const bruto = (hi - lo) / Math.max(1, marcasDeseadas);
  const magnitud = 10 ** Math.floor(Math.log10(bruto));
  const norm = bruto / magnitud;
  const paso = (norm <= 1 ? 1 : norm <= 2 ? 2 : norm <= 5 ? 5 : 10) * magnitud;
  const piso = Math.floor(lo / paso) * paso;
  const techo = Math.ceil(hi / paso) * paso;
  const marcas: number[] = [];
  for (let v = piso; v <= techo + paso * 0.001 && marcas.length < 12; v += paso) marcas.push(Math.abs(v) < 1e-9 ? 0 : v);
  return { lo: piso, hi: techo, paso, marcas };
}

const fijo = (v: number, dec: number) => v.toFixed(dec);

export function rotuloY(v: number, paso: number, moneda: boolean): string {
  const signo = v < 0 ? "−" : "";
  const a = Math.abs(v);
  const pesos = moneda ? "$" : "";
  if (a >= 10_000) {
    const k = a / 1000;
    return `${signo}${pesos}${k >= 100 ? fijo(k, 0) : fijo(k, 1)}k`;
  }
  const dec = paso < 0.1 ? 2 : paso < 1 ? 1 : 0;
  const cuerpo = dec === 0 ? new Intl.NumberFormat(undefined, { maximumFractionDigits: 0 }).format(a) : fijo(a, dec);
  return `${signo}${pesos}${cuerpo}`;
}

const MESES = ["ene", "feb", "mar", "abr", "may", "jun", "jul", "ago", "sep", "oct", "nov", "dic"];

export function diaCorto(iso: string): string | null {
  const p = iso.split("-").filter((s) => s !== "");
  if (p.length !== 3) return null;
  const m = entero(p[1]), d = entero(p[2]);
  if (m === null || d === null || m < 1 || m > 12) return null;
  return `${d} ${MESES[m - 1]}`;
}

function entero(s: string): number | null {
  return /^[+-]?\d+$/.test(s) ? Number(s) : null;
}

export interface MarcaX { indice: number; rotulo: string }

export function marcasX(fechas: readonly string[], dias: number, anchoDisponible: number, anchoRotulo = 46): MarcaX[] {
  if (fechas.length < 2) return [];
  const caben = Math.max(2, Math.trunc(anchoDisponible / anchoRotulo));
  const ideal = dias <= 7 ? fechas.length : dias <= 31 ? 5 : 4;
  const quiero = Math.min(ideal, caben);
  if (quiero < 2) return [];
  const idx: number[] = [];
  for (let k = 0; k < quiero; k++) {
    const i = Math.round((k / (quiero - 1)) * (fechas.length - 1));
    if (idx[idx.length - 1] !== i) idx.push(i);
  }
  const out: MarcaX[] = [];
  for (const i of idx) {
    const r = diaCorto(fechas[i]);
    if (r !== null) out.push({ indice: i, rotulo: r });
  }
  return out;
}
