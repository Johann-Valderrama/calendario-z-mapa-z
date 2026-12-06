import type { Lienzo } from "../lienzo";

export {
  rutaDe, rutear, rerutear, reruteaTodo, reencaminarAfectados, reencaminarTodo, huerfanos, obstaculoDe,
  enAngulosRectos, type OpcionesRuteo,
} from "./conectores";
export {
  SALIDA, MARGEN_ZONA, bocaDelLado, anclaje, ladoElegido, ladoIntencional, ladoMasCercano, normal,
  pegarALosBordes, colapsarColineales, ortogonal, type Obstaculo, type OpcionesOrtogonal,
} from "./ruteo";

export function activarRuteoConector(_lienzo: Lienzo): void {}
