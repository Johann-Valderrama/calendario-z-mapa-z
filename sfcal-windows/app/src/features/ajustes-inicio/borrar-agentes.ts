import { invoke } from "@tauri-apps/api/core";

export interface AlmacenBorrarAgentes {
  estado(): Promise<boolean>;
  fijar(valor: boolean): Promise<boolean>;
}

export const almacenBorrarTauri: AlmacenBorrarAgentes = {
  estado: () => invoke<boolean>("api_borrar_estado"),
  fijar: (valor) => invoke<boolean>("api_borrar_fijar", { valor }),
};

export class ControlBorrarAgentes {
  private _activo = false;
  private _ocupado = false;
  private _error: string | null = null;
  private oyentes = new Set<() => void>();

  constructor(private almacen: AlmacenBorrarAgentes) {}

  get activo(): boolean { return this._activo; }
  get ocupado(): boolean { return this._ocupado; }
  get error(): string | null { return this._error; }

  suscribir(fn: () => void): () => void {
    this.oyentes.add(fn);
    return () => this.oyentes.delete(fn);
  }

  private avisar(): void {
    for (const fn of [...this.oyentes]) fn();
  }

  async cargar(): Promise<void> {
    try {
      this._activo = await this.almacen.estado();
    } catch {
      this._activo = false;
    }
    this.avisar();
  }

  async alternar(): Promise<void> {
    if (this._ocupado) return;
    this._ocupado = true;
    this._error = null;
    this.avisar();
    try {
      this._activo = await this.almacen.fijar(!this._activo);
    } catch (e) {
      this._error = String(e instanceof Error ? e.message : e);
    }
    this._ocupado = false;
    this.avisar();
  }
}
