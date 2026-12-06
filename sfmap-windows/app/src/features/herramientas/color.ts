export interface Rgb { r: number; g: number; b: number }
export interface Hsv { h: number; s: number; v: number }

const acotar = (v: number) => Math.max(0, Math.min(1, v));

export function hsvARgb({ h, s, v }: Hsv): Rgb {
  const hh = (((h % 1) + 1) % 1) * 6, i = Math.floor(hh), f = hh - i;
  const p = v * (1 - s), q = v * (1 - s * f), t = v * (1 - s * (1 - f));
  const [r, g, b] = [[v, t, p], [q, v, p], [p, v, t], [p, q, v], [t, p, v], [v, p, q]][i % 6];
  return { r: Math.round(r * 255), g: Math.round(g * 255), b: Math.round(b * 255) };
}

export function rgbAHsv({ r, g, b }: Rgb): Hsv {
  const R = r / 255, G = g / 255, B = b / 255, mx = Math.max(R, G, B), mn = Math.min(R, G, B), d = mx - mn;
  let h = 0;
  if (d > 0) h = mx === R ? ((G - B) / d + 6) % 6 : mx === G ? (B - R) / d + 2 : (R - G) / d + 4;
  return { h: h / 6, s: mx === 0 ? 0 : d / mx, v: mx };
}

export const rgbAHex = ({ r, g, b }: Rgb): string =>
  "#" + [r, g, b].map((c) => Math.round(Math.max(0, Math.min(255, c))).toString(16).padStart(2, "0")).join("");

export function hexARgb(hex: string): Rgb | null {
  const m = /^#?([0-9a-f]{6})$/i.exec(hex.trim());
  if (!m) return null;
  const n = parseInt(m[1], 16);
  return { r: (n >> 16) & 255, g: (n >> 8) & 255, b: n & 255 };
}

export const colorEnCuadro = (tono: number, x: number, y: number, w: number, alto: number): string =>
  rgbAHex(hsvARgb({ h: tono, s: acotar(x / w), v: 1 - acotar(y / alto) }));
