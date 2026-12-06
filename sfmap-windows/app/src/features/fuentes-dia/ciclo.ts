import type { DateKit } from "../dia";
import { leerEventos } from "./calendario";
import { estadoVacio, huella, ventana, type EstadoDia } from "./estado";
import { leerFiltro, leerHabitos } from "./archivos";
import { leerCompletadas, leerTareas } from "./tareas";
import type { Servicio } from "./tipos";

export const PERIODO_CALENDARIO_MS = 180_000;
export const PERIODO_TAREAS_MS = 120_000;
export const PERIODO_HABITOS_MS = 15_000;

export interface DependenciasCiclo {
  servicio: Servicio;
  kit: DateKit;
  ahora: () => Date;
  programar: (tarea: () => void, cadaMs: number) => () => void;
  alVolver?: (cb: () => void) => () => void;
  alCambiar?: () => void;
}

export interface Ciclo {
  estado(): EstadoDia;
  encender(): void;
  apagar(): void;
  refrescarTodo(): Promise<void>;
  refrescarCalendario(): Promise<void>;
  refrescarTareas(): Promise<void>;
  refrescarHabitos(forzar?: boolean): Promise<void>;
}

export function crearCiclo(dep: DependenciasCiclo): Ciclo {
  const estado = estadoVacio();
  const enVuelo = new Map<string, Promise<void>>();
  let huellaVista = "";
  let encendido = false;
  let parar: (() => void)[] = [];
  let mtimeHabitos: number | null | undefined;
  let mtimeFiltro: number | null | undefined;

  const avisarSiCambio = () => {
    const h = huella(estado);
    if (h === huellaVista) return;
    huellaVista = h;
    dep.alCambiar?.();
  };

  const unico = (clave: string, trabajo: () => Promise<void>): Promise<void> => {
    const previo = enVuelo.get(clave);
    if (previo) return previo;
    const p = (async () => {
      try {
        await trabajo();
      } finally {
        enVuelo.delete(clave);
      }
      avisarSiCambio();
    })();
    enVuelo.set(clave, p);
    return p;
  };

  const refrescarCalendario = () =>
    unico("cal", async () => {
      const [desde, hasta] = ventana(dep.kit, dep.ahora());
      const { lectura, calendarios } = await leerEventos(dep.servicio, dep.kit, dep.ahora, desde, hasta);
      if (lectura.valor !== undefined) {
        estado.eventos = lectura;
        estado.calendarios = calendarios;
      } else {
        estado.eventos = { ...estado.eventos, fallo: lectura.fallo };
      }
    });

  const refrescarTareas = () =>
    unico("todo", async () => {
      const [l, completadas] = await Promise.all([leerTareas(dep.servicio, dep.ahora), leerCompletadas(dep.servicio, dep.kit, dep.ahora)]);
      estado.completadas = completadas;
      estado.tareas = l.valor !== undefined ? l : { ...estado.tareas, fallo: l.fallo };
    });

  const refrescarHabitos = (forzar = false) =>
    unico("hab", async () => {
      const [h, f] = await Promise.all([dep.servicio.archivo("habitos").catch(() => null), dep.servicio.archivo("filtro").catch(() => null)]);
      const mh = h?.mtimeMs ?? null;
      const mf = f?.mtimeMs ?? null;
      if (!forzar && mtimeHabitos !== undefined && mtimeHabitos === mh && mtimeFiltro === mf) return;
      mtimeHabitos = mh;
      mtimeFiltro = mf;
      const { filtro } = await leerFiltro(dep.servicio);
      estado.filtro = filtro;
      const l = await leerHabitos(dep.servicio, dep.kit, dep.ahora, dep.ahora());
      estado.habitos = l.valor !== undefined ? l : { ...estado.habitos, fallo: l.fallo };
    });

  const refrescarTodo = async () => {
    await Promise.all([refrescarCalendario(), refrescarTareas(), refrescarHabitos(true)]);
  };

  return {
    estado: () => estado,
    encender() {
      if (encendido) return;
      encendido = true;
      void refrescarTodo();
      parar = [
        dep.programar(() => void refrescarCalendario(), PERIODO_CALENDARIO_MS),
        dep.programar(() => void refrescarTareas(), PERIODO_TAREAS_MS),
        dep.programar(() => void refrescarHabitos(), PERIODO_HABITOS_MS),
      ];
      if (dep.alVolver) parar.push(dep.alVolver(() => void refrescarTodo()));
    },
    apagar() {
      parar.forEach((p) => p());
      parar = [];
      encendido = false;
    },
    refrescarTodo,
    refrescarCalendario,
    refrescarTareas,
    refrescarHabitos,
  };
}
