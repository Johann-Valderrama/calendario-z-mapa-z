import { exportar, importar, type Documento, type Elemento } from "../modelo";
import {
  avisoDescarga, cajaPng, cajaPngQueCabe, incrustarImagenes, mensajeDe, mensajeImportar, nombreDescarga, NO_GUARDADO, tituloDescarga,
} from "./reglas";

export interface Puertas {
  elegirAbrir(): Promise<string | null>;
  elegirGuardar(nombre: string, tipo: "sfmap" | "png", titulo?: string): Promise<string | null>;
  leer(ruta: string): Promise<string>;
  escribir(ruta: string, datos: Uint8Array): Promise<void>;
  revelar(ruta: string): Promise<void>;
  decir(texto: string, error: boolean): void;
  alertar(texto: string): void;
  cerrarEditor(): void;
  esperarGuardado(): Promise<boolean>;
  crearYAbrir(nombre: string, documento: Documento): Promise<string>;
  encuadrar(): void;
  paginaActual(): { nombre: string; documento: Documento } | null;
  elementos(): readonly Elemento[];
  renderPng(elementos: readonly Elemento[], escala?: number): Promise<Uint8Array>;
  incrustar(src: string): Promise<string>;
}

export interface ResultadoImportar { id: string; nombre: string; enlacesOmitidos: number }

export class Portatil {
  importando = false;

  constructor(private readonly p: Puertas) {}

  private fallo(texto: string): void {
    this.p.decir(texto, true);
    this.p.alertar(texto);
  }

  async importar(ruta?: string): Promise<ResultadoImportar | null> {
    if (this.importando) return null;
    this.importando = true;
    let texto: string | null = null;
    try {
      const r = ruta ?? await this.p.elegirAbrir();
      if (!r) return null;
      texto = await this.p.leer(r);
      const imp = importar(texto);
      this.p.cerrarEditor();
      if (!(await this.p.esperarGuardado())) throw new Error(NO_GUARDADO);
      const id = await this.p.crearYAbrir(imp.nombre, imp.documento);
      this.p.encuadrar();
      this.p.decir(`Importado · ${imp.nombre}`, false);
      return { id, nombre: imp.nombre, enlacesOmitidos: imp.enlacesOmitidos };
    } catch (e) {
      this.fallo(mensajeImportar(texto, e));
      return null;
    } finally {
      this.importando = false;
    }
  }

  async descargar(plantilla: boolean, op: { ruta?: string; revelar?: boolean } = {}): Promise<string | null> {
    this.p.cerrarEditor();
    const pag = this.p.paginaActual();
    if (!pag) return null;
    try {
      const ruta = op.ruta ?? await this.p.elegirGuardar(nombreDescarga(pag.nombre, plantilla), "sfmap", tituloDescarga(plantilla));
      if (!ruta) return null;
      const doc = await incrustarImagenes(pag.documento, (src) => this.p.incrustar(src));
      const { texto, enlacesOmitidos } = exportar(pag.nombre, doc, plantilla);
      await this.p.escribir(ruta, new TextEncoder().encode(texto));
      this.p.decir(avisoDescarga(enlacesOmitidos), false);
      if (op.revelar !== false) void this.p.revelar(ruta).catch(() => undefined);
      return ruta;
    } catch (e) {
      this.fallo(mensajeDe(e));
      return null;
    }
  }

  async exportarPng(op: { ruta?: string } = {}): Promise<string | null> {
    const els = this.p.elementos();
    const caja = cajaPngQueCabe(els);
    if (!cajaPng(els)) { this.p.decir("nada que exportar", false); return null; }
    if (!caja) { this.p.decir("⚠︎ el lienzo es demasiado grande para exportar", true); return null; }
    const ruta = op.ruta ?? await this.p.elegirGuardar(this.p.paginaActual()?.nombre || "lienzo", "png").catch((e) => {
      this.p.decir(`⚠︎ ${mensajeDe(e)}`, true);
      return null;
    });
    if (!ruta) return null;
    try {
      const png = await this.p.renderPng(els, caja.escala);
      await this.p.escribir(ruta, png);
      this.p.decir(`exportado · ${caja.ancho}×${caja.alto}`, false);
      return ruta;
    } catch (e) {
      this.p.decir(`⚠︎ ${mensajeDe(e)}`, true);
      return null;
    }
  }
}
