import type { Lienzo, SesionPagina } from "../lienzo";
import type { Documento } from "../modelo";
import {
  DEBOUNCE_MS, LENTO_MS, SONDEO_MS, TOPE_CIERRE_MS, causaDe, debeRecargar, esSoloLectura, type EstadoVisible,
} from "./reglas";

export interface Puertas {
  leerVersion(id: string): Promise<number>;
  leerPagina(id: string): Promise<{ id: string; nombre: string; version: number; documento: Documento }>;
  decir(texto: string, error: boolean): void;
  manoOcupada(): boolean;
  soloLectura(): boolean;
  cerrarEditor(guardar: boolean): void;
}

export interface InfoGuardado { estado: EstadoVisible; detalle: string; id: string | null; version: number; sucio: boolean }

const dormir = (ms: number) => new Promise<void>((ok) => setTimeout(ok, ms));

export class Guardado {
  estado: EstadoVisible = "guardado";
  detalle = "";
  private debounce: ReturnType<typeof setTimeout> | null = null;
  private lento: ReturnType<typeof setTimeout> | null = null;
  private sondeo: ReturnType<typeof setInterval> | null = null;
  private vuelo: Promise<boolean> | null = null;
  private recarga: Promise<void> | null = null;
  private sondeando = false;
  private oyentes = new Set<(i: InfoGuardado) => void>();
  private quitar: (() => void)[] = [];

  constructor(readonly lienzo: Lienzo, readonly sesion: SesionPagina, private readonly p: Puertas, opc: { sondeo?: boolean } = {}) {
    this.quitar.push(lienzo.on("documento", (persistente) => { if (persistente) this.alEditar(); }));
    this.quitar.push(lienzo.on("pagina", () => queueMicrotask(() => this.alAbrir())));
    if (opc.sondeo !== false) this.sondeo = setInterval(() => void this.sondear(), SONDEO_MS);
  }

  get info(): InfoGuardado {
    const s = this.sesion;
    return { estado: this.estado, detalle: this.detalle, id: s.id, version: s.version, sucio: s.sucio };
  }

  alCambiar(f: (i: InfoGuardado) => void): () => void {
    this.oyentes.add(f);
    return () => this.oyentes.delete(f);
  }

  get enVuelo(): boolean { return this.vuelo !== null; }


  private alEditar(): void {
    if (!this.sesion.id) return;
    this.poner("pendiente", "");
    this.p.decir("sin guardar", false);
    this.cancelarDebounce();
    this.debounce = setTimeout(() => { this.debounce = null; void this.guardarAhora(); }, DEBOUNCE_MS);
  }

  private alAbrir(): void {
    if (this.sesion.sucio) return;
    this.cancelarDebounce();
    this.poner("guardado", "");
  }

  guardarAhora(): Promise<boolean> {
    this.cancelarDebounce();
    if (this.vuelo) return this.vuelo;
    const s = this.sesion;
    if (!s.id || !s.sucio) return Promise.resolve(true);
    if (this.p.soloLectura()) { this.soloLecturaSinGuardar(); return Promise.resolve(false); }
    this.vuelo = this.bucle(s.id).finally(() => { this.vuelo = null; });
    return this.vuelo;
  }

  private async bucle(id: string): Promise<boolean> {
    const s = this.sesion;
    this.lento = setTimeout(() => {
      this.lento = null;
      if (this.vuelo && s.id === id) { this.poner("guardando", ""); this.p.decir("guardando…", false); }
    }, LENTO_MS);
    try {
      for (;;) {
        if (this.recarga) await this.recarga.catch(() => undefined);
        if (s.id !== id || !s.sucio) break;
        await s.guardar();
      }
      this.cancelarLento();
      if (s.id === id) { this.poner("guardado", ""); this.p.decir("guardado", false); }
      return true;
    } catch (e) {
      this.cancelarLento();
      if (esSoloLectura(e)) { this.soloLecturaSinGuardar(); return false; }
      if (s.id === id) {
        const causa = causaDe(e);
        this.poner("error", causa);
        this.p.decir(`⚠︎ no guardó: ${causa}`, true);
      }
      return false;
    }
  }

  private soloLecturaSinGuardar(): void {
    this.sesion.sucio = false;
    this.p.decir("sin guardar (solo lectura)", false);
  }

  esperarGuardado(tope = TOPE_CIERRE_MS): Promise<boolean> {
    const s = this.sesion;
    let vencido = false;
    const reloj = dormir(tope).then(() => { vencido = true; return false; });
    const todo = (async () => {
      while (!vencido && s.id && (s.sucio || this.vuelo || s.guardando)) {
        if (!(await this.guardarAhora())) return false;
        if (s.guardando && !this.vuelo) await s.guardar().catch(() => undefined);
        else if (s.sucio) await dormir(50);
      }
      return !s.sucio || !s.id;
    })();
    return Promise.race([todo, reloj]);
  }

  cerrar(tope = TOPE_CIERRE_MS): Promise<boolean> {
    this.p.cerrarEditor(true);
    return this.esperarGuardado(tope);
  }


  async recargar(): Promise<boolean> {
    const s = this.sesion;
    const id = s.id;
    if (!id) return false;
    this.cancelarDebounce();
    if (this.vuelo) await this.vuelo;
    if (this.recarga) await this.recarga.catch(() => undefined);
    this.p.cerrarEditor(false);
    this.p.decir("abriendo…", false);
    try {
      await s.abrir(id);
      this.p.decir("", false);
      return true;
    } catch (e) {
      this.p.decir(`⚠︎ ${causaDe(e)}`, true);
      return false;
    }
  }

  async recargarTrasChoqueDelAgente(sigueIgual: () => boolean): Promise<boolean> {
    const s = this.sesion;
    const id = s.id;
    if (!id) return false;
    if (this.vuelo) await this.vuelo;
    if (this.recarga) await this.recarga.catch(() => undefined);
    if (s.id !== id || !sigueIgual() || this.p.manoOcupada()) return false;
    let pg;
    try { pg = await this.p.leerPagina(id); } catch { return false; }
    if (s.id !== id || !sigueIgual() || this.p.manoOcupada()) return false;
    this.cancelarDebounce();
    this.p.cerrarEditor(false);
    s.nombre = pg.nombre;
    s.version = pg.version;
    this.lienzo.cargarDocumento(pg.documento, { recarga: true });
    s.sucio = false;
    s.estado = "guardado";
    this.poner("guardado", "");
    this.p.decir("", false);
    return true;
  }

  async sondear(): Promise<void> {
    const s = this.sesion;
    const id = s.id;
    if (!id || this.sondeando || this.recarga) return;
    this.sondeando = true;
    try {
      this.adoptarErrorAjeno();
      let remota: number | null;
      try { remota = await this.p.leerVersion(id); } catch { return; }
      if (!this.puedeRecargar(id, remota)) return;
      this.p.decir("cambió en otro sitio · recargando…", false);
      await this.recargarSiSigueLimpio(id);
    } finally {
      this.sondeando = false;
    }
  }

  private puedeRecargar(id: string, remota: number | null): boolean {
    const s = this.sesion;
    return s.id === id && debeRecargar(remota, s.version, s.sucio, s.guardando || this.vuelo !== null, this.p.manoOcupada());
  }

  private recargarSiSigueLimpio(id: string): Promise<void> {
    const s = this.sesion;
    const sello = s.sello;
    const r = (async () => {
      let pg;
      try { pg = await this.p.leerPagina(id); } catch { this.p.decir("", false); return; }
      if (s.sello !== sello || !this.puedeRecargar(id, pg.version)) {
        if (s.sello === sello) this.p.decir("", false);
        return;
      }
      s.nombre = pg.nombre;
      s.version = pg.version;
      this.lienzo.cargarDocumento(pg.documento, { recarga: true });
      s.sucio = false;
      s.estado = "guardado";
      this.p.decir("", false);
    })();
    this.recarga = r.finally(() => { this.recarga = null; });
    return this.recarga;
  }

  private adoptarErrorAjeno(): void {
    const s = this.sesion;
    if (!this.vuelo && s.estado === "error" && s.sucio && this.estado !== "error") this.poner("error", causaDe(s.ultimoError));
  }


  private poner(estado: EstadoVisible, detalle: string): void {
    if (estado === this.estado && detalle === this.detalle) return;
    this.estado = estado;
    this.detalle = detalle;
    const i = this.info;
    for (const f of this.oyentes) f(i);
  }

  private cancelarDebounce(): void { if (this.debounce) { clearTimeout(this.debounce); this.debounce = null; } }
  private cancelarLento(): void { if (this.lento) { clearTimeout(this.lento); this.lento = null; } }

  destruir(): void {
    this.cancelarDebounce();
    this.cancelarLento();
    if (this.sondeo) clearInterval(this.sondeo);
    for (const q of this.quitar.splice(0)) q();
    this.oyentes.clear();
  }
}
