
export const tamRotulo = (ancho: number): number => Math.min(24, Math.max(13, 13 + (ancho - 900) / 320));

export function xPastilla(alin: string, x: number, ancho: number, anchoPastilla: number): number {
  switch (alin) {
    case "center": return x + (ancho - anchoPastilla) / 2;
    case "right": return x + ancho - anchoPastilla - 10;
    default: return x + 10;
  }
}
