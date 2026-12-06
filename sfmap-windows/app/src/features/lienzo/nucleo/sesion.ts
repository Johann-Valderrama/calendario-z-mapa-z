import * as biblioteca from "../../biblioteca";
import type { Documento } from "../../modelo";
import type { Lienzo } from "./lienzo";


export interface Almacen {
  abrir(id: string): Promise<{ id: string; nombre: string; version: number; documento: Documento }>;
  guardar(id: string, versionEsperada: number, documento: Documento): Promise<number>;
}

export type EstadoGuardado = "guardado" | "pendiente" | "guardando" | "error";

export class SesionPagina {
  id: string | null = null;
  nombre = "";
  version = 0;
  sucio = false;
  sello = 0;
  estado: EstadoGuardado = "guardado";
  ultimoError: unknown = null;
  private vuelo: Promise<number> | null = null;
  private quitar: () => void;

  constructor(readonly lienzo: Lienzo, readonly almacen: Almacen = biblioteca) {
    this.quitar = lienzo.on("documento", (persistente) => {
      if (!persistente) return;
      this.sucio = true;
      this.sello++;
      if (this.estado !== "guardando") this.estado = "pendiente";
    });
  }

  async abrir(id: string): Promise<void> {
    const p = await this.almacen.abrir(id);
    const recarga = this.id === id;
    this.id = p.id;
    this.nombre = p.nombre;
    this.version = p.version;
    this.lienzo.cargarDocumento(p.documento, { recarga });
    if (!recarga) this.ponerCamaraInicial(p.documento);
    this.sucio = false;
    this.estado = "guardado";
  }

  ponerCamaraInicial(doc: Documento): void {
    const c = doc.camera as { x?: unknown; y?: unknown; zoom?: unknown } | undefined;
    if (c && typeof c.x === "number" && typeof c.y === "number" && typeof c.zoom === "number") {
      this.lienzo.camara.poner({ x: c.x, y: c.y, zoom: c.zoom });
    } else {
      this.lienzo.encuadrar(this.lienzo.elementos.map((e) => String(e.id)));
    }
  }

  guardar(): Promise<number> {
    if (this.vuelo) return this.vuelo;
    const id = this.id;
    if (!id) return Promise.reject(new Error("No hay pagina abierta en la sesion"));
    const sello = this.sello;
    this.estado = "guardando";
    this.vuelo = this.almacen.guardar(id, this.version, this.lienzo.documento).then(
      (v) => {
        this.version = v;
        if (this.sello === sello) { this.sucio = false; this.estado = "guardado"; } else this.estado = "pendiente";
        this.ultimoError = null;
        return v;
      },
      (err: unknown) => { this.estado = "error"; this.ultimoError = err; throw err; },
    ).finally(() => { this.vuelo = null; });
    return this.vuelo;
  }

  get guardando(): boolean { return this.vuelo !== null; }

  cerrar(): void { this.quitar(); }
}
