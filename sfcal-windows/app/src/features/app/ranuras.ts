import type { CalEvent, TodoTask } from "../modelo";
import { Emisor } from "./emisor";

export interface TareasDelDia {
  conHora: TodoTask[];
  sinHora: TodoTask[];
}

export interface InfoBloqueTarea {
  alto: number;
  ancho: number;
  fontScale: number;
}

export interface FuenteTareas {
  tasksOn(dia: Date): TareasDelDia;
  pintarBloque(el: HTMLElement, tarea: TodoTask, info: InfoBloqueTarea): void;
  pintarPastilla(el: HTMLElement, tarea: TodoTask, info: { compacta: boolean }): void;
  suscribir(fn: () => void): () => void;
  readonly error?: string | null;
}

export interface MapaInteracciones {
  "abrir-evento": { evento: CalEvent; ancla: HTMLElement };
  "abrir-tarea": { tarea: TodoTask; ancla: HTMLElement; flecha: "derecha" | "abajo" };
  "completar-tarea": { tarea: TodoTask };
}

export type TipoInteraccion = keyof MapaInteracciones;

const SIN_TAREAS: TareasDelDia = { conHora: [], sinHora: [] };

export class Ranuras {
  private fuentes: FuenteTareas[] = [];
  private quitarSuscripcion: (() => void) | null = null;
  private manejadores = new Map<TipoInteraccion, ((datos: never) => boolean | void)[]>();
  private emisorTareas = new Emisor<void>();


  ponerTareas(fuente: FuenteTareas): () => void {
    this.fuentes.push(fuente);
    this.reengancharTareas();
    return () => {
      this.fuentes = this.fuentes.filter((f) => f !== fuente);
      this.reengancharTareas();
    };
  }

  get tareas(): FuenteTareas | null {
    return this.fuentes[this.fuentes.length - 1] ?? null;
  }

  tareasDelDia(dia: Date): TareasDelDia {
    return this.tareas?.tasksOn(dia) ?? SIN_TAREAS;
  }

  errorTareas(): string | null {
    return this.tareas?.error ?? null;
  }

  suscribirTareas(fn: () => void): () => void {
    return this.emisorTareas.suscribir(fn);
  }

  private reengancharTareas(): void {
    this.quitarSuscripcion?.();
    this.quitarSuscripcion = this.tareas?.suscribir(() => this.emisorTareas.emitir()) ?? null;
    this.emisorTareas.emitir();
  }


  alInteractuar<T extends TipoInteraccion>(tipo: T, fn: (datos: MapaInteracciones[T]) => boolean | void): () => void {
    const lista = this.manejadores.get(tipo) ?? [];
    const f = fn as (datos: never) => boolean | void;
    this.manejadores.set(tipo, [...lista, f]);
    return () => {
      this.manejadores.set(tipo, (this.manejadores.get(tipo) ?? []).filter((x) => x !== f));
    };
  }

  interactuar<T extends TipoInteraccion>(tipo: T, datos: MapaInteracciones[T]): boolean {
    const lista = [...(this.manejadores.get(tipo) ?? [])].reverse() as ((d: MapaInteracciones[T]) => boolean | void)[];
    for (const fn of lista) if (fn(datos) !== false) return true;
    return false;
  }
}
