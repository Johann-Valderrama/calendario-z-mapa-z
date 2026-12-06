import type { CalAccount } from "../modelo";
import {
  aErrorConectar, etiquetaInicial, etiquetaValida, normalizarEtiqueta, vistaDeError,
  type AccionError, type ErrorConectar, type ErrorVista,
} from "./logica";
import type { CuentaConectada, PuenteConectar } from "./puente";

export type Paso = "inicio" | "llave" | "calendario" | "permiso" | "listo";
export type Ocupado = "red" | "permiso" | "guardando" | null;

export interface EstadoAsistente {
  readonly abierto: boolean;
  readonly paso: Paso;
  readonly ocupado: Ocupado;
  readonly error: ErrorVista | null;
  readonly llave: string | null;
  readonly etiqueta: string;
  readonly pedirEtiqueta: boolean;
  readonly reconectar: boolean;
  readonly pendiente: boolean;
  readonly cuenta: CuentaConectada | null;
  readonly llaveBorrada: boolean;
}

export const NUMERO_DE_PASO: Record<Paso, number | null> = { inicio: null, llave: 1, calendario: 2, permiso: 3, listo: null };

export interface OpcionesControlador {
  cuentas(): readonly CalAccount[];
  recargarCuentas(): Promise<void>;
  cada?(fn: () => void, ms: number): () => void;
}

const CERRADO: EstadoAsistente = {
  abierto: false, paso: "inicio", ocupado: null, error: null, llave: null, etiqueta: "", pedirEtiqueta: false,
  reconectar: false, pendiente: false, cuenta: null, llaveBorrada: false,
};

export const SONDEO_MS = 1000;

export class ControladorConectar {
  private e: EstadoAsistente = CERRADO;
  private oyentes = new Set<(e: EstadoAsistente) => void>();
  private pararSondeo: (() => void) | null = null;
  private buscando = false;
  private ultimo: (() => Promise<void>) | null = null;
  private generacion = 0;

  constructor(private puente: PuenteConectar, private o: OpcionesControlador) {}

  get estado(): EstadoAsistente { return this.e; }

  suscribir(fn: (e: EstadoAsistente) => void): () => void {
    this.oyentes.add(fn);
    return () => this.oyentes.delete(fn);
  }

  private poner(p: Partial<EstadoAsistente>): void {
    this.e = { ...this.e, ...p };
    for (const f of [...this.oyentes]) f(this.e);
  }

  abrir(op: { etiqueta?: string } = {}): void {
    if (this.e.abierto) return;
    this.generacion++;
    const et = etiquetaInicial(this.o.cuentas(), op.etiqueta);
    this.e = { ...CERRADO, abierto: true, etiqueta: et ?? "", pedirEtiqueta: et === null, reconectar: !!op.etiqueta };
    this.poner({});
  }

  cerrar(): void {
    if (!this.e.abierto) return;
    this.detenerSondeo();
    this.generacion++;
    this.ultimo = null;
    this.puente.olvidar().catch(() => undefined);
    this.e = CERRADO;
    this.poner({});
  }

  private async intentar(ocupado: Ocupado, f: (vivo: () => boolean) => Promise<void>): Promise<void> {
    const g = this.generacion;
    const vivo = () => g === this.generacion;
    this.ultimo = () => this.intentar(ocupado, f);
    this.poner({ ocupado, error: null });
    try {
      await f(vivo);
    } catch (err) {
      if (vivo()) this.fallo(aErrorConectar(err));
    } finally {
      if (vivo()) this.poner({ ocupado: null });
    }
  }

  private fallo(e: ErrorConectar): void {
    const pendiente = e.codigo === "api-apagada" || e.codigo === "disco" ? { pendiente: true } : {};
    this.poner({ error: vistaDeError(e), ...pendiente });
  }

  empezar(): Promise<void> {
    return this.intentar("red", async (vivo) => {
      await this.puente.revisarRed();
      if (!vivo()) return;
      if (this.e.reconectar && (await this.puente.usarLlaveGuardada(this.e.etiqueta))) {
        if (vivo()) this.poner({ paso: "permiso", error: null });
        return;
      }
      if (vivo()) await this.irALlave();
    });
  }

  private async irALlave(): Promise<void> {
    this.poner({ paso: "llave", llave: null, error: null });
    await this.puente.vigilarDescargas();
    this.detenerSondeo();
    const cada = this.o.cada ?? ((fn, ms) => { const t = setInterval(fn, ms); return () => clearInterval(t); });
    this.pararSondeo = cada(() => void this.buscar(false), SONDEO_MS);
  }

  private detenerSondeo(): void {
    this.pararSondeo?.();
    this.pararSondeo = null;
  }

  abrirEnlace(cual: "llave" | "calendario"): Promise<void> {
    return this.intentar(null, () => this.puente.abrirEnlace(cual));
  }

  async buscar(cualquiera: boolean): Promise<void> {
    if (this.buscando || this.e.paso !== "llave" || this.e.llave) return;
    const g = this.generacion;
    this.buscando = true;
    try {
      const r = await this.puente.buscarLlave(cualquiera);
      if (g !== this.generacion || !r) return;
      this.detenerSondeo();
      this.poner({ llave: r.nombre, error: null, paso: "calendario" });
    } catch (err) {
      if (g === this.generacion) this.fallo(aErrorConectar(err));
    } finally {
      this.buscando = false;
    }
  }

  llavePerdida(): void {
    this.fallo({ codigo: "sin-llave", detalle: "" });
  }

  yaActive(): Promise<void> {
    if (this.e.pendiente) return this.guardarDeNuevo();
    this.poner({ paso: "permiso", error: null });
    return Promise.resolve();
  }

  ponerEtiqueta(t: string): void {
    this.e = { ...this.e, etiqueta: t };
  }

  darPermiso(): Promise<void> {
    const et = this.e.pedirEtiqueta ? normalizarEtiqueta(this.e.etiqueta) : this.e.etiqueta;
    if (this.e.pedirEtiqueta && !etiquetaValida(et)) {
      this.fallo({ codigo: "etiqueta-invalida", detalle: "" });
      return Promise.resolve();
    }
    if (this.e.pedirEtiqueta && this.o.cuentas().some((c) => c.id === et)) {
      this.fallo({ codigo: "etiqueta-existe", detalle: "" });
      return Promise.resolve();
    }
    this.poner({ paso: "permiso", pendiente: false });
    return this.intentar("permiso", async (vivo) => {
      const c = await this.puente.darPermiso(et, this.e.reconectar);
      if (vivo()) await this.exito(c, vivo);
    });
  }

  private guardarDeNuevo(): Promise<void> {
    return this.intentar("guardando", async (vivo) => {
      const c = await this.puente.reintentarCuenta();
      if (vivo()) await this.exito(c, vivo);
    });
  }

  private async exito(c: CuentaConectada, vivo: () => boolean): Promise<void> {
    this.poner({ ocupado: "guardando" });
    await this.o.recargarCuentas();
    if (vivo()) this.poner({ cuenta: c, paso: "listo", pendiente: false, error: null });
  }

  cancelarPermiso(): void {
    this.puente.cancelar().catch(() => undefined);
  }

  borrarLlave(): Promise<void> {
    return this.intentar(null, async (vivo) => {
      await this.puente.borrarLlave();
      if (vivo()) this.poner({ llaveBorrada: true });
    });
  }

  accion(a: AccionError): Promise<void> {
    switch (a) {
      case "reintentar": return this.ultimo?.() ?? Promise.resolve();
      case "reabrir-llave": return this.intentar(null, () => this.irALlave());
      case "reabrir-calendario": this.poner({ paso: "calendario", error: null }); return Promise.resolve();
      case "dar-permiso": return this.darPermiso();
      case "guardar-de-nuevo": return this.guardarDeNuevo();
    }
  }
}
