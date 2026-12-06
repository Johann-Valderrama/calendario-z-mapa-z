const AVANCE_SF_MONO = 5.5;

export function trackingRotulo(avanceLetra: number): string {
  return avanceLetra >= AVANCE_SF_MONO ? "0.5px" : "1.2px";
}

export function medirAvanceLetra(familia: string): number {
  const ctx = familia.trim() ? document.createElement("canvas").getContext("2d") : null;
  if (!ctx) return 0;
  ctx.font = `800 9px ${familia}`;
  return ctx.measureText("SEMANA").width / 6;
}
