import { registrarHerramienta, type Lienzo } from "../lienzo";
import { activarAviso } from "./aviso";
import { filtroGoma, herramientaGoma, olvidarDesvanecido, superposicionDisco } from "./gesto";

export {
  ajustesGoma, ponerGoma, alCambiarGoma, textoGoma,
} from "./ajustes";
export {
  GROSORES_GOMA, ALCANCES, MINIMO_PANTALLA, MAXIMO_PANTALLA, radioMundo, radioPantalla, grosorAjustado, alcanza, alcanzados,
  distanciaACaja, distanciaAlBorde, type Alcance, type AjustesGoma,
} from "./regla";
export { mostrarAviso, avisoActual } from "./aviso";
export { ID_GOMA, CURSOR_PUNTO_FINO, marcadosPorLaGoma, desvaneciendoAhora } from "./gesto";

export function activarGoma(lienzo: Lienzo): () => void {
  const quitar = [
    registrarHerramienta(herramientaGoma()),
    filtroGoma(),
    superposicionDisco(),
    activarAviso(),
    lienzo.on("salir", () => lienzo.redibujar()),
    lienzo.on("pagina", (recarga) => { if (!recarga) olvidarDesvanecido(lienzo); }),
  ];
  return () => { for (const q of quitar) q(); };
}
