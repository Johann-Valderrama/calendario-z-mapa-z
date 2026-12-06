import type { AlmacenInicio, InfoInicio } from "./almacen";

const SIN_INFO: InfoInicio = { disponible: false, activo: false, primeraVez: false };

export class ControlInicio {
  private _info: InfoInicio = SIN_INFO;
  private _error: string | null = null;
  private _ocupado = false;
  private oyentes = new Set<() => void>();

  constructor(private almacen: AlmacenInicio) {}

  get info(): Readonly<InfoInicio> { return this._info; }
  get error(): string | null { return this._error; }
  get ocupado(): boolean { return this._ocupado; }

  suscribir(fn: () => void): () => void {
    this.oyentes.add(fn);
    return () => this.oyentes.delete(fn);
  }

  private avisar(): void {
    for (const fn of [...this.oyentes]) fn();
  }

  async cargar(): Promise<InfoInicio> {
    try {
      this._info = await this.almacen.estado();
      this._error = null;
    } catch {
      this._info = SIN_INFO;
    }
    this.avisar();
    return this._info;
  }

  async fijar(activo: boolean): Promise<void> {
    if (this._ocupado || !this._info.disponible) return;
    this._ocupado = true;
    this._error = null;
    this.avisar();
    try {
      const quedo = await this.almacen.fijar(activo);
      this._info = { ...this._info, activo: quedo };
    } catch (e) {
      this._error = String(e instanceof Error ? e.message : e);
    }
    this._ocupado = false;
    this.avisar();
  }

  alternar(): Promise<void> {
    return this.fijar(!this._info.activo);
  }

  async marcarVisto(): Promise<void> {
    if (!this._info.primeraVez) return;
    this._info = { ...this._info, primeraVez: false };
    await this.almacen.visto().catch(() => undefined);
  }

  salir(): Promise<void> {
    return this.almacen.salir().catch(() => undefined);
  }
}
