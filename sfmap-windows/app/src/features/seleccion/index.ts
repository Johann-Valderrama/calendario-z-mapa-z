import { registrarAtajo, registrarGesto, registrarHerramienta, type Lienzo } from "../lienzo";
import { atajoDiagrama } from "./diagrama";
import { atajosSeleccion, apagarHover, gestoConector, gestoManijas, herramientaSeleccionar } from "./gestos";

export {
  ajustarAngulo, anguloHacia, cursorDeManija, redimensionar, cajaProporcional, imantar, IMAN_PX, candidatoConexion,
  cajaFantasma, cajaEnDireccion, opuesto, expandirSeleccion, normalizarRect, dentroDeMarco, type Iman,
} from "./geometria";
export {
  FLECHAS, esFlecha, moverVolatil, empujar, duplicar, insertarCodo, ponerCodos, reenganchar, conectar,
  type PedidoConexion,
} from "./operaciones";
export {
  PRIORIDAD_MANIJAS, PRIORIDAD_CONECTOR, HERRAMIENTAS_PUNTERO, DOBLE_CLIC_S, CURSOR_GIRO, hoverEn, hoverActual, apagarHover,
  capturaConectar, pulsarSeleccion,
} from "./gestos";
export { ponerGanchos, pedirEdicion, type Ganchos } from "./ganchos";
export { idsDelDiagrama } from "./diagrama";

export function activarSeleccion(lienzo: Lienzo): () => void {
  const quitar = [
    registrarHerramienta(herramientaSeleccionar()),
    registrarGesto(gestoManijas()),
    registrarGesto(gestoConector()),
    ...atajosSeleccion().map(registrarAtajo),
    registrarAtajo(atajoDiagrama()),
    lienzo.on("tecla", () => apagarHover(lienzo)),
    lienzo.on("herramienta", () => apagarHover(lienzo)),
  ];
  return () => { for (const q of quitar) q(); };
}
