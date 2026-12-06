import { registrarGesto, type Lienzo } from "../lienzo";
import { gestoDial } from "./gesto";
import { seguirProcedencia } from "./procedencia";

export { ultimoPunteroFueLapiz } from "./procedencia";
export { pasoDeEje, decidir, PRIORIDAD_DIAL, type Decision } from "./reglas";

export function activarDialTableta(_lienzo: Lienzo): () => void {
  const quitar = [seguirProcedencia(), registrarGesto(gestoDial())];
  return () => { for (const q of quitar) q(); };
}
