import { escribirRenglon, fuenteCss } from "../pintor-texto";

export interface OpcionesTexto {
  tamano: number;
  peso: number;
  color: string;
  mono?: boolean;
  espaciado?: number;
}

const familia = (mono: boolean | undefined) => (mono ? "jetbrains-mono" : "montserrat");

let medidor: CanvasRenderingContext2D | null = null;
function contextoMedida(): CanvasRenderingContext2D | null {
  if (medidor) return medidor;
  if (typeof document === "undefined") return null;
  medidor = document.createElement("canvas").getContext("2d");
  return medidor;
}

export function anchoTexto(s: string, tamano: number, peso: number, mono = false, espaciado = 0): number {
  if (s === "") return 0;
  const ctx = contextoMedida();
  if (!ctx) return Array.from(s).length * tamano * (mono ? 0.6 : 0.55);
  ctx.font = fuenteCss(familia(mono), peso, tamano, false);
  ctx.letterSpacing = `${espaciado}px`;
  return ctx.measureText(s).width;
}

export function pintarTexto(ctx: CanvasRenderingContext2D, s: string, x: number, y: number, o: OpcionesTexto): void {
  if (s === "") return;
  ctx.save();
  ctx.font = fuenteCss(familia(o.mono), o.peso, o.tamano, false);
  ctx.letterSpacing = `${o.espaciado ?? 0}px`;
  ctx.fillStyle = o.color;
  ctx.textAlign = "left";
  ctx.textBaseline = "alphabetic";
  escribirRenglon(ctx, s, x, y + o.tamano * 0.82, o.tamano);
  ctx.restore();
}

export function cortar(s: string, ancho: number, tamano: number, peso: number, mono = false): string {
  if (anchoTexto(s, tamano, peso, mono) <= ancho) return s;
  let t = Array.from(s);
  while (t.length > 0 && anchoTexto(t.join("") + "…", tamano, peso, mono) > ancho) t = t.slice(0, -1);
  return t.join("").trim() + "…";
}

export function envolver(s: string, ancho: number, tamano: number, peso: number, lineas: number): string[] {
  if (!(lineas > 1) || anchoTexto(s, tamano, peso) <= ancho) return [cortar(s, ancho, tamano, peso)];
  const out: string[] = [];
  let actual = "";
  for (const palabra of s.split(" ").filter((p) => p !== "")) {
    const prueba = actual === "" ? palabra : `${actual} ${palabra}`;
    if (anchoTexto(prueba, tamano, peso) <= ancho) actual = prueba;
    else {
      if (actual !== "") out.push(actual);
      actual = palabra;
      if (out.length === lineas - 1) break;
    }
  }
  if (out.length < lineas && actual !== "") {
    const usadas = out.join(" ");
    const resto = usadas === "" ? s : Array.from(s).slice(Array.from(usadas).length + 1).join("");
    out.push(cortar(resto, ancho, tamano, peso));
  }
  return out.slice(0, lineas);
}
