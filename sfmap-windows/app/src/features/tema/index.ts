import type { Lienzo } from "../lienzo";
import { registrarFondo } from "../lienzo";
import { pintarFondo } from "./fondo";
import { temaClaro } from "./tokens";

export { temaClaro, temaOscuro } from "./tokens";
export type { Tema, Trazo, EstiloRol, Tinte, Bisel, Cromo } from "./tokens";
export {
  temaDe, temaPorNombre, rolDe, claseConector, trazoConector, trazoDeClase, nombreTinte, tinteDe, rampa, rellenoSeccion,
  tintaSobre, trazoElegido, colorResaltado, rellenoDe, contornoDe, radioDe, colorTextoParte, colorTextoBloque, colorTintaDe,
  dashDe, aplicarTrazo, SOMBRA_FIGURA,
} from "./resolver";
export { parsearColor, aCss, colorLiteral, conAlfa, mezclar, seParece, type Rgba } from "./color";
export { ponerModoFondo, modoFondo, pintarFondo, pasoParaZoom, type ModoFondo } from "./fondo";

export function activarTema(lienzo: Lienzo): () => void {
  const quitar = registrarFondo((ctx, info) => pintarFondo(ctx, info));
  lienzo.ponerTema(temaClaro);
  return quitar;
}
