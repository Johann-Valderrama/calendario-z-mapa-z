import type { Ciclo, EstadoDia } from "../fuentes-dia";
import { usaNube, type ModoBiblioteca } from "../nube";
import type { Cronista } from "./cronista";

export interface FuenteDelDia {
  estado(): EstadoDia;
  refrescarTodo(): Promise<void>;
  encender(modo: ModoBiblioteca): Ciclo | Cronista;
  activa(): Ciclo | Cronista;
}

export function crearFuenteDelDia(local: Ciclo, cronista: Cronista): FuenteDelDia {
  let activa: Ciclo | Cronista = local;
  return {
    estado: () => activa.estado(),
    refrescarTodo: () => activa.refrescarTodo(),
    encender(modo) {
      activa = usaNube(modo) ? cronista : local;
      activa.encender();
      return activa;
    },
    activa: () => activa,
  };
}
