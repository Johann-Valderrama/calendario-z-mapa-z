import type { Elemento } from "../modelo";
import { registrarPintor, type InfoPintado } from "../lienzo";
import { precargarFuentes } from "./fuentes";
import { escribir, pintarBloqueTexto, pintarTextoLigado as pintarLigado } from "./pintor";

export { fuenteCss, precargarFuentes } from "./fuentes";

export function escribirRenglon(ctx: CanvasRenderingContext2D, linea: string, x: number, base: number, tamano: number): void {
  escribir(ctx, linea, x, base, tamano, false);
}

export function activarPintorTexto(): () => void {
  void precargarFuentes();
  return registrarPintor("text", { pintar: pintarBloqueTexto });
}

export function pintarTextoLigado(ctx: CanvasRenderingContext2D, e: Elemento, info: InfoPintado): void {
  pintarLigado(ctx, e, info);
}
