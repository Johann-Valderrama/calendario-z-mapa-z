import { guardadoDe } from "../guardado";
import { registrarAtajo, type Lienzo } from "../lienzo";
import { puertasReales, recargarORelanzar, type Puertas } from "./relanzar";

export { recargarORelanzar, type Puertas } from "./relanzar";

const PRIORIDAD = 800;

export function activarRelanzar(lienzo: Lienzo): () => void {
  const puertas: Puertas = {
    ...puertasReales,
    guardarAhora: async () => guardadoDe(lienzo)?.guardarAhora(),
    refrescarDia: async () => (globalThis as { __sfmap?: { ciclo?: { refrescarTodo?: () => Promise<void> } } }).__sfmap?.ciclo?.refrescarTodo?.(),
    recargar: async () => guardadoDe(lienzo)?.recargar(),
  };
  return registrarAtajo({
    id: "relanzar:recargar", combo: "Ctrl+R", prioridad: PRIORIDAD, enCampos: true, repetir: false,
    accion: () => { void recargarORelanzar(puertas); },
  });
}
