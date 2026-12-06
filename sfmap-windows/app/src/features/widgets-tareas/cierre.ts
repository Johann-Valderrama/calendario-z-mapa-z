import { cerrarTarea, type Servicio } from "../fuentes-dia";
import { desmarcarCerrada, estaCerrada, marcarCerrada, tareaEn } from "./casillas";

export interface DependenciasCierre {
  servicio: Servicio;
  redibujar: () => void;
  avisar: (mensaje: string, error: boolean) => void;
  refrescar: () => Promise<void>;
}

export interface CierreDeTareas {
  pulsarCasilla(id: string): Promise<boolean>;
  pulsarEn(idWidget: string, punto: { x: number; y: number }, margen?: number): Promise<boolean>;
}

export function crearCierreDeTareas(dep: DependenciasCierre): CierreDeTareas {
  const pulsarCasilla = async (id: string): Promise<boolean> => {
    if (estaCerrada(id)) return false;
    marcarCerrada(id);
    dep.redibujar();
    const fallo = await cerrarTarea(dep.servicio, id);
    if (fallo !== null) {
      desmarcarCerrada(id);
      dep.redibujar();
      dep.avisar(`⚠︎ no se pudo cerrar la tarea · ${fallo}`, true);
    } else {
      dep.avisar("tarea cerrada ✓", false);
      await dep.refrescar();
    }
    return true;
  };
  return {
    pulsarCasilla,
    async pulsarEn(idWidget, punto, margen) {
      const id = tareaEn(idWidget, punto, margen);
      return id !== null && pulsarCasilla(id);
    },
  };
}
