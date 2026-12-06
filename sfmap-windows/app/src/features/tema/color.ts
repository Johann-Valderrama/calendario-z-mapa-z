
export interface Rgba { r: number; g: number; b: number; a: number }

const NUMERO = /^[+-]?(\d+\.?\d*|\.\d+)([eE][+-]?\d+)?$/;
const HEX = /^[0-9a-fA-F]+$/;
const acotar = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));

export function parsearColor(entrada: string): Rgba | null {
  let s = entrada.trim();
  if (s.startsWith("rgba(") || s.startsWith("rgb(")) {
    const n = s.slice(s.indexOf("(") + 1, -1).split(",").map((p) => p.trim()).filter((p) => NUMERO.test(p)).map(Number);
    if (n.length < 3) return null;
    return { r: acotar(n[0], 0, 255), g: acotar(n[1], 0, 255), b: acotar(n[2], 0, 255), a: acotar(n.length > 3 ? n[3] : 1, 0, 1) };
  }
  if (!s.startsWith("#")) return null;
  s = s.slice(1);
  if (s.length === 3) s = [...s].map((c) => c + c).join("");
  if (!HEX.test(s)) return null;
  const v = parseInt(s, 16);
  if (s.length === 6) return { r: (v >>> 16) & 255, g: (v >>> 8) & 255, b: v & 255, a: 1 };
  if (s.length === 8) return { r: (v >>> 24) & 255, g: (v >>> 16) & 255, b: (v >>> 8) & 255, a: (v & 255) / 255 };
  return null;
}

export function aCss(c: Rgba): string {
  const h = (v: number) => Math.round(v).toString(16).padStart(2, "0");
  if (c.a >= 1) return `#${h(c.r)}${h(c.g)}${h(c.b)}`;
  return `rgba(${Math.round(c.r)},${Math.round(c.g)},${Math.round(c.b)},${Math.round(c.a * 1000) / 1000})`;
}

export function colorLiteral(v: unknown): string | undefined {
  if (typeof v !== "string") return undefined;
  const c = parsearColor(v);
  return c ? aCss(c) : undefined;
}

export function conAlfa(color: string, a: number): string {
  const c = parsearColor(color);
  return c ? aCss({ ...c, a: acotar(a, 0, 1) }) : color;
}

type M3 = number[][];
const por = (m: M3, v: number[]) => m.map((f) => f[0] * v[0] + f[1] * v[1] + f[2] * v[2]);
function inversa(m: M3): M3 {
  const [[a, b, c], [d, e, f], [g, h, i]] = m;
  const det = a * (e * i - f * h) - b * (d * i - f * g) + c * (d * h - e * g);
  return [[e * i - f * h, c * h - b * i, b * f - c * e], [f * g - d * i, a * i - c * g, c * d - a * f],
    [d * h - e * g, b * g - a * h, a * e - b * d]].map((fila) => fila.map((v) => v / det));
}
function aXyz(primarios: number[][]): M3 {
  const col = primarios.map(([x, y]) => [x / y, 1, (1 - x - y) / y]);
  const p: M3 = [0, 1, 2].map((k) => col.map((c) => c[k]));
  const s = por(inversa(p), [0.3127 / 0.329, 1, (1 - 0.3127 - 0.329) / 0.329]);
  return p.map((fila) => fila.map((v, k) => v * s[k]));
}
const SRGB = aXyz([[0.64, 0.33], [0.30, 0.60], [0.15, 0.06]]);
const GENERICO = aXyz([[0.63, 0.34], [0.295, 0.605], [0.155, 0.077]]);
const SRGB_A_GENERICO = (() => { const g = inversa(GENERICO); return SRGB.map((_, i) => [0, 1, 2].map((k) => g[i].reduce((s, v, j) => s + v * SRGB[j][k], 0))); })();
const GENERICO_A_SRGB = inversa(SRGB_A_GENERICO);
const lineal = (u: number) => (u <= 0.04045 ? u / 12.92 : Math.pow((u + 0.055) / 1.055, 2.4));
const codificado = (u: number) => (u <= 0.0031308 ? u * 12.92 : 1.055 * Math.pow(u, 1 / 2.4) - 0.055);
const aGenerico = (c: Rgba) => por(SRGB_A_GENERICO, [c.r, c.g, c.b].map((v) => lineal(v / 255))).map((v) => Math.pow(acotar(v, 0, 1), 1 / 1.8));
const deGenerico = (v: number[]) => por(GENERICO_A_SRGB, v.map((x) => Math.pow(x, 1.8))).map((x) => codificado(acotar(x, 0, 1)) * 255);

export function mezclar(base: string, fraccion: number, otro: string): string {
  const a = parsearColor(base), b = parsearColor(otro);
  if (!a || !b) return base;
  const f = acotar(fraccion, 0, 1);
  const m = (x: number, y: number) => x * (1 - f) + y * f;
  const ga = aGenerico(a), gb = aGenerico(b);
  const [r, g, bl] = deGenerico([0, 1, 2].map((k) => m(ga[k], gb[k])));
  return aCss({ r, g, b: bl, a: m(a.a, b.a) });
}

export function luminancia(color: string): number {
  const c = parsearColor(color);
  if (!c) return 0;
  const lin = (v: number) => { const u = v / 255; return u <= 0.03928 ? u / 12.92 : Math.pow((u + 0.055) / 1.055, 2.4); };
  return 0.2126 * lin(c.r) + 0.7152 * lin(c.g) + 0.0722 * lin(c.b);
}

export function seParece(a: string, b: string): boolean {
  const x = parsearColor(a), y = parsearColor(b);
  if (!x || !y) return false;
  return Math.abs(x.r - y.r) / 255 < 0.04 && Math.abs(x.g - y.g) / 255 < 0.04 && Math.abs(x.b - y.b) / 255 < 0.04
    && x.a > 0.9 && y.a > 0.9;
}
