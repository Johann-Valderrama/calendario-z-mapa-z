import { crearCiclo, huella, lecturaVacia, type DependenciasCiclo, type EstadoDia, type Lectura } from "../fuentes-dia";
import { usaNube, type ModoBiblioteca } from "../nube";
import { leerPuntosMrr, type FuenteMrr, type PuntoMrr } from "./mrr";

export const PERIODO_MRR_MS = 1_800_000;
export const VARA_MRR_MS = 6 * 3_600_000;

export interface EstadoCronista extends EstadoDia {
  mrr: Lectura<PuntoMrr[]>;
}

export interface DependenciasCronista extends DependenciasCiclo {
  mrr: FuenteMrr;
}

export interface Cronista {
  estado(): EstadoCronista;
  encender(): void;
  apagar(): void;
  refrescarTodo(): Promise<void>;
  refrescarMrr(): Promise<void>;
}

export function crearCronista(dep: DependenciasCronista): Cronista {
  let mrr: Lectura<PuntoMrr[]> = lecturaVacia();
  let huellaVista = "";
  let encendido = false;
  let enVuelo: Promise<void> | null = null;
  let parar: (() => void)[] = [];

  const huellaDelDia = (): string => `${huella(ciclo.estado())};|;${(mrr.valor ?? []).map((p) => `${p.dia}|${p.mrr}`).join(";")}`;

  const avisarSiCambio = () => {
    const h = huellaDelDia();
    if (h === huellaVista) return;
    huellaVista = h;
    dep.alCambiar?.();
  };

  const ciclo = crearCiclo({ ...dep, alVolver: undefined, alCambiar: avisarSiCambio });

  const refrescarMrr = (): Promise<void> => {
    if (enVuelo) return enVuelo;
    enVuelo = (async () => {
      try {
        const l = await leerPuntosMrr(dep.mrr, dep.kit, dep.ahora);
        mrr = l.valor !== undefined ? l : { ...mrr, fallo: l.fallo };
      } finally {
        enVuelo = null;
      }
      avisarSiCambio();
    })();
    return enVuelo;
  };

  const refrescarTodo = async () => {
    await Promise.all([ciclo.refrescarTodo(), refrescarMrr()]);
  };

  return {
    estado: () => ({ ...ciclo.estado(), mrr }),
    encender() {
      if (encendido) return;
      encendido = true;
      ciclo.encender();
      void refrescarMrr();
      parar = [dep.programar(() => void refrescarMrr(), PERIODO_MRR_MS)];
      if (dep.alVolver) parar.push(dep.alVolver(() => void refrescarTodo()));
    },
    apagar() {
      ciclo.apagar();
      parar.forEach((p) => p());
      parar = [];
      encendido = false;
    },
    refrescarTodo,
    refrescarMrr,
  };
}

export function arrancarCronista(modo: ModoBiblioteca, cronista: Cronista): boolean {
  if (!usaNube(modo)) return false;
  cronista.encender();
  return true;
}
