import type { Preferencias } from "../modelo";
import { Emisor } from "./emisor";
import { acotarHourHeight } from "./estado";

export interface AlmacenPreferencias {
  leerPreferencias(): Promise<Preferencias>;
  guardarPreferencias(p: Preferencias): Promise<void>;
}

export const PREFERENCIAS_POR_DEFECTO: Readonly<Preferencias> = {
  dark: true,
  hourHeight: 60,
  sidebarVisible: true,
  todoistVisible: true,
  taskDurations: {},
  defaultCalendar: null,
  mirrorCalendar: null,
};

export class ServicioPreferencias {
  private p: Preferencias = { ...PREFERENCIAS_POR_DEFECTO, taskDurations: {} };
  private cola: Promise<void> = Promise.resolve();
  private _errorCarga: string | null = null;
  private _ultimoErrorGuardar: string | null = null;
  private emisor = new Emisor<ReadonlySet<keyof Preferencias>>();

  constructor(private almacen: AlmacenPreferencias) {}

  async cargar(): Promise<void> {
    try {
      const leidas = await this.almacen.leerPreferencias();
      this.p = { ...PREFERENCIAS_POR_DEFECTO, ...leidas, hourHeight: acotarHourHeight(leidas.hourHeight) };
    } catch (e) {
      this._errorCarga = String(e instanceof Error ? e.message : e);
      console.warn("[sfcal] preferencias por defecto:", this._errorCarga);
    }
  }

  get actual(): Preferencias {
    return { ...this.p, taskDurations: { ...this.p.taskDurations } };
  }

  get errorCarga(): string | null { return this._errorCarga; }
  get ultimoErrorGuardar(): string | null { return this._ultimoErrorGuardar; }

  cambiar(parcial: Partial<Preferencias>): Promise<void> {
    const cambiadas = new Set<keyof Preferencias>();
    for (const k of Object.keys(parcial) as (keyof Preferencias)[]) {
      const v = parcial[k];
      if (v === undefined) continue;
      if (JSON.stringify(v) !== JSON.stringify(this.p[k])) cambiadas.add(k);
    }
    if (!cambiadas.size) return this.cola;
    this.p = { ...this.p, ...parcial };
    this.emisor.emitir(cambiadas);
    const copia = this.actual;
    this.cola = this.cola.then(() =>
      this.almacen.guardarPreferencias(copia).then(
        () => { this._ultimoErrorGuardar = null; },
        (e) => {
          this._ultimoErrorGuardar = String(e instanceof Error ? e.message : e);
          console.warn("[sfcal] no se pudieron guardar las preferencias:", this._ultimoErrorGuardar);
        },
      ),
    );
    return this.cola;
  }

  suscribir(fn: (claves: ReadonlySet<keyof Preferencias>) => void): () => void {
    return this.emisor.suscribir(fn);
  }
}
