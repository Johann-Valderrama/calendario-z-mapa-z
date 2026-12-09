import { registrarAtajo, type Lienzo, type SesionPagina } from "../lienzo";
import * as almacen from "../biblioteca";
import { ErrorBiblioteca, type Carpeta, type ResumenPagina } from "../biblioteca";
import { guardadoDe } from "../guardado";
import type { Documento } from "../modelo";
import { confirmar, elegir, mostrarAviso } from "./dialogos";
import { instalarEstilos } from "./estilos";
import {
  carpetasDe, firmaListas, lienzosDe, lienzoVecino, nombreLargoDe, paginasDe, planDe, porNombre, raizDe, rutaDe, type Fila,
} from "./modelo";
import {
  clampAncho, guardarAncho, guardarUltima, guardarUltimaDe, leerAncho, leerUltimaDe,
} from "./preferencias";
import { Vista } from "./vista";


export interface InfoFila {
  tipo: Fila["tipo"];
  id: string | null;
  fila: Fila;
  el: HTMLElement;
  clave: string;
}

export interface ItemMenuExt { id: string; texto: string; accion: () => void; peligro?: boolean }

export interface Extension {
  decorarFila?(el: HTMLElement, info: InfoFila): void;
  alPulsarPagina?(ev: MouseEvent, id: string): boolean | void;
  itemsMenu?(info: InfoFila, items: ItemMenuExt[]): ItemMenuExt[] | void;
  alReconstruir?(): void;
  alCambiarEspacio?(espacio: string | null): void;
}

const NOMBRE_PAGINA = "Lienzo nuevo";
const NOMBRE_CARPETA = "Carpeta nueva";

export class Lateral {
  paginas: ResumenPagina[] = [];
  carpetas: Carpeta[] = [];
  espacio: string | null = null;
  activa: string | null;
  foco: string | null = null;
  filtro = "";
  abierto = true;
  ancho = leerAncho();
  seguirEspacio = false;
  cargado = false;
  readonly expandidas = new Set<string>();
  orden: (a: string, b: string) => number = porNombre;
  readonly extensiones: Extension[] = [];
  readonly vista: Vista;

  private ordenAbiertas: string[] = [];
  private oyentes = new Set<() => void>();
  private quitar: (() => void)[] = [];
  private firma = "";
  private seqLista = 0;
  private cola: Promise<unknown> = Promise.resolve();
  private temaVisto: unknown;

  constructor(readonly lienzo: Lienzo, readonly sesion: SesionPagina) {
    instalarEstilos();
    this.activa = sesion.id;
    this.vista = new Vista(this);
    lienzo.contenedor.append(this.vista.capa, this.vista.modal);
    this.publicarAncho();
    this.vista.ponerAbierto(true);
    this.temaVisto = lienzo.tema;

    this.quitar.push(
      lienzo.on("pagina", (recarga) => this.alAbrirPagina(recarga)),
      lienzo.on("cuadro", () => {
        if (lienzo.tema === this.temaVisto) return;
        this.temaVisto = lienzo.tema;
        this.vista.aplicarTema();
      }),
      registrarAtajo({
        id: "lateral:lienzo-nuevo", combo: "Ctrl+N", prioridad: 700, enCampos: true, repetir: false,
        accion: () => { void this.crearPagina(this.carpetaContexto ?? this.espacio); },
      }),
      registrarAtajo({
        id: "lateral:carpeta-nueva", combo: "Ctrl+Shift+N", prioridad: 700, enCampos: true, repetir: false,
        accion: () => { void this.crearCarpeta(this.espacio); },
      }),
      registrarAtajo({
        id: "lateral:panel", combo: "Ctrl+Shift+B", prioridad: 700, enCampos: true, repetir: false,
        accion: () => { this.alternar(); },
      }),
      registrarAtajo({
        id: "lateral:lienzo-siguiente", combo: "Ctrl+PageDown", prioridad: 700, enCampos: true, repetir: false,
        accion: () => { this.abrirVecino(1); },
      }),
      registrarAtajo({
        id: "lateral:lienzo-anterior", combo: "Ctrl+PageUp", prioridad: 700, enCampos: true, repetir: false,
        accion: () => { this.abrirVecino(-1); },
      }),
    );
    const aviso = () => { void this.refrescar(); };
    window.addEventListener("sfmap:biblioteca-cambio", aviso);
    this.quitar.push(() => window.removeEventListener("sfmap:biblioteca-cambio", aviso));
    void this.refrescar();
  }

  destruir(): void {
    for (const q of this.quitar) q();
    this.vista.destruir();
    this.oyentes.clear();
  }


  get carpetaContexto(): string | null {
    for (let i = this.ordenAbiertas.length - 1; i >= 0; i--) {
      const id = this.ordenAbiertas[i];
      if (this.carpetas.some((c) => c.id === id) && this.expandidas.has(id)) return id;
    }
    return null;
  }

  get carpetasVisibles(): Carpeta[] { return carpetasDe(this.carpetas, this.espacio); }
  get paginasVisibles(): ResumenPagina[] { return paginasDe(this.paginas, this.carpetas, this.espacio); }
  plan(): Fila[] {
    return planDe({ paginas: this.paginas, carpetas: this.carpetas, espacio: this.espacio, expandidas: this.expandidas, filtro: this.filtro, orden: this.orden });
  }
  rutaDePagina(id: string | null): string | null { return rutaDe(this.paginas, this.carpetas, id); }
  nombreDePagina(id: string | null): string | null { return this.paginas.find((p) => p.id === id)?.nombre ?? null; }

  alCambiar(f: () => void): () => void {
    this.oyentes.add(f);
    return () => { this.oyentes.delete(f); };
  }
  private emitir(): void { for (const f of [...this.oyentes]) f(); }

  extender(ext: Extension): () => void {
    this.extensiones.push(ext);
    this.vista.pintar();
    return () => { const i = this.extensiones.indexOf(ext); if (i >= 0) this.extensiones.splice(i, 1); };
  }


  alternar(): void { this.ponerAbierto(!this.abierto); }

  ponerAbierto(abierto: boolean): void {
    if (this.abierto === abierto) return;
    this.abierto = abierto;
    this.publicarAncho();
    this.vista.ponerAbierto(abierto);
    this.emitir();
    this.lienzo.canvas.focus({ preventScroll: true });
  }

  ponerAncho(w: number, persistir = true): void {
    this.ancho = clampAncho(w);
    this.publicarAncho();
    this.vista.ajustarNombres();
    if (persistir) guardarAncho(this.ancho);
    this.emitir();
  }

  private publicarAncho(): void {
    const c = this.lienzo.contenedor.style;
    c.setProperty("--sfl-ancho", `${this.ancho}px`);
    c.setProperty("--sf-lateral-ancho", this.abierto ? `${this.ancho}px` : "0px");
  }

  ponerFiltro(texto: string): void {
    if (texto === this.filtro) return;
    this.filtro = texto;
    this.vista.pintar();
  }


  ponerEspacio(id: string | null): void {
    if (id === this.espacio) return;
    this.espacio = id;
    this.expandidas.clear();
    this.ordenAbiertas = [];
    this.foco = null;
    for (const ext of this.extensiones) ext.alCambiarEspacio?.(id);
    this.vista.pintar();
    this.emitir();
  }

  irAEspacio(id: string | null): void {
    this.ponerEspacio(id);
    if (!id) return;
    const dentro = paginasDe(this.paginas, this.carpetas, id);
    const recordada = leerUltimaDe(id);
    const destino = dentro.find((p) => p.id === recordada)
      ?? lienzosDe(dentro, id)[0]
      ?? [...dentro].sort((a, b) => this.orden(a.nombre, b.nombre))[0];
    if (!destino) return;
    if (destino.id === this.sesion.id) { this.activa = destino.id; this.vista.pintar(); return; }
    void this.abrirPagina(destino.id);
  }

  alternarExpansion(id: string): void {
    if (this.expandidas.has(id)) {
      this.expandidas.delete(id);
      this.ordenAbiertas = this.ordenAbiertas.filter((x) => x !== id);
    } else {
      this.expandidas.add(id);
      this.ordenAbiertas = [...this.ordenAbiertas.filter((x) => x !== id), id];
    }
    this.vista.pintar();
  }

  abrirCarpeta(id: string): void {
    this.expandidas.add(id);
    this.ordenAbiertas = [...this.ordenAbiertas.filter((x) => x !== id), id];
    this.vista.pintar();
  }

  plegar(id: string): void {
    this.expandidas.delete(id);
    this.ordenAbiertas = this.ordenAbiertas.filter((x) => x !== id);
    this.vista.pintar();
  }

  ponerFoco(id: string | null): void {
    if (this.foco === id) return;
    this.foco = id;
    this.vista.pintar();
  }

  ponerOrden(cmp: (a: string, b: string) => number): void {
    this.orden = cmp;
    this.vista.pintar();
  }


  async refrescar(forzar = false): Promise<boolean> {
    const n = ++this.seqLista;
    let lista: almacen.Listado;
    try { lista = await almacen.listar(); } catch (e) { this.decir(`⚠︎ ${mensaje(e)}`, true); return false; }
    if (n !== this.seqLista) return false;
    const firma = firmaListas(lista.paginas, lista.carpetas);
    const cambio = !this.cargado || firma !== this.firma;
    this.paginas = lista.paginas;
    this.carpetas = lista.carpetas;
    this.firma = firma;
    this.cargado = true;
    if (this.espacio && !this.carpetas.some((c) => c.id === this.espacio)) { this.ponerEspacio(null); return true; }
    if (cambio || forzar) { this.vista.pintar(); this.emitir(); }
    return cambio;
  }


  elegirPagina(id: string): Promise<boolean> {
    this.foco = this.paginas.find((p) => p.id === id)?.carpeta ?? null;
    return this.abrirPagina(id);
  }

  abrirPagina(id: string, opc: { sinGuardar?: boolean } = {}): Promise<boolean> {
    const t = this.cola.then(() => this.abrirAhora(id, opc.sinGuardar === true));
    this.cola = t.catch(() => undefined);
    return t;
  }

  abrirVecino(paso: 1 | -1): void {
    const id = lienzoVecino(this.paginas, this.sesion.id, paso, this.orden);
    if (id) void this.abrirPagina(id);
  }

  private async abrirAhora(id: string, sinGuardar: boolean): Promise<boolean> {
    const s = this.sesion;
    if (s.id === id) return true;
    if (s.id && !sinGuardar) {
      const g = guardadoDe(this.lienzo);
      let ok = true;
      try { ok = g ? await g.esperarGuardado() : (s.sucio ? (await s.guardar(), true) : true); } catch (e) { ok = false; this.decir(`⚠︎ No se pudo guardar el lienzo actual, así que no se abrió otro: ${mensaje(e)}`, true); return false; }
      if (!ok) { this.decir("⚠︎ No se pudo guardar el lienzo actual, así que no se abrió otro.", true); return false; }
    }
    this.decir("abriendo…");
    try { await s.abrir(id); } catch (e) { this.decir(`⚠︎ ${mensaje(e)}`, true); return false; }
    this.decir("");
    this.lienzo.canvas.focus({ preventScroll: true });
    return true;
  }

  private alAbrirPagina(recarga: boolean): void {
    const id = this.sesion.id;
    this.activa = id;
    if (id && !recarga) {
      this.lienzo.ponerHerramienta("seleccionar");
      guardarUltima(id);
      const carpeta = this.paginas.find((p) => p.id === id)?.carpeta;
      const raiz = raizDe(this.carpetas, carpeta);
      if (raiz) {
        guardarUltimaDe(raiz, id);
        if (this.seguirEspacio && this.espacio !== raiz) this.ponerEspacio(raiz);
      }
    }
    this.vista.pintar();
    this.emitir();
  }


  crearPagina(carpeta: string | null = this.carpetaContexto ?? this.espacio, opc: { nombre?: string; documento?: Documento } = {}): Promise<ResumenPagina | null> {
    return this.intentar(async () => {
      const p = await almacen.crear(opc.nombre ?? NOMBRE_PAGINA, carpeta, opc.documento);
      await this.refrescar(true);
      if (carpeta) this.abrirCarpeta(carpeta);
      await this.abrirPagina(p.id);
      return p;
    });
  }

  crearCarpeta(madre: string | null = this.espacio): Promise<Carpeta | null> {
    return this.intentar(async () => {
      const c = await almacen.crearCarpeta(NOMBRE_CARPETA, madre);
      await this.refrescar(true);
      if (madre) this.abrirCarpeta(madre);
      this.decir("carpeta creada");
      return c;
    });
  }

  renombrar(info: InfoFila, nombre: string): Promise<void> {
    if (!info.id) return Promise.resolve();
    return info.tipo === "pagina" ? this.renombrarPagina(info.id, nombre) : this.renombrarCarpeta(info.id, nombre);
  }

  async renombrarPagina(id: string, nombre: string): Promise<void> {
    nombre = nombre.trim();
    if (!nombre) return;
    await this.intentar(async () => {
      const s = this.sesion;
      if (id === s.id) { while (s.guardando) await s.guardar().catch(() => undefined); }
      const v = await almacen.renombrarPagina(id, nombre);
      if (id === s.id) { s.nombre = nombre; s.version = v; }
      await this.refrescar(true);
    });
    this.vista.pintar();
  }

  async renombrarCarpeta(id: string, nombre: string): Promise<void> {
    nombre = nombre.trim();
    if (!nombre) return;
    await this.intentar(async () => { await almacen.renombrarCarpeta(id, nombre); await this.refrescar(true); });
    this.vista.pintar();
  }

  async moverPagina(id: string, carpeta: string | null): Promise<void> {
    await this.intentar(async () => {
      await almacen.moverPagina(id, carpeta);
      await this.refrescar(true);
      this.decir(carpeta ? "movido" : "sacado de la carpeta");
    });
  }

  async anidarCarpeta(id: string, madre: string | null): Promise<void> {
    await this.intentar(async () => {
      await almacen.moverCarpeta(id, madre);
      await this.refrescar(true);
      if (madre) this.abrirCarpeta(madre);
      this.decir(madre ? "carpeta anidada" : "carpeta sacada");
    });
  }

  async elegirDestinoYMover(id: string): Promise<void> {
    const p = this.paginas.find((x) => x.id === id);
    if (!p) return;
    const opciones = [{ texto: "Sin carpeta (la raíz)", valor: "" }];
    const ordenadas = [...this.carpetas].sort((a, b) => this.orden(nombreLargoDe(this.carpetas, a.id), nombreLargoDe(this.carpetas, b.id)));
    for (const c of ordenadas) if (c.id !== p.carpeta) opciones.push({ texto: nombreLargoDe(this.carpetas, c.id), valor: c.id });
    const filtradas = p.carpeta ? opciones : opciones.slice(1);
    if (!filtradas.length) { this.decir("Todavía no hay carpetas a donde mover."); return; }
    const r = await elegir(this.vista.modal, { titulo: `Mover «${p.nombre}» a…`, opciones: filtradas, testid: "dialogo-mover" });
    if (r === null) return;
    await this.moverPagina(id, r === "" ? null : r);
  }

  async borrarPagina(id: string): Promise<void> {
    await this.intentar(async () => {
      await almacen.borrarPagina(id);
      await this.refrescar(true);
      this.decir("borrado");
      await this.abrirOtraSiHaceFalta([id]);
    });
  }

  async borrarPaginas(ids: string[]): Promise<number> {
    let hechos = 0;
    const idos: string[] = [];
    for (const id of ids) {
      try { await almacen.borrarPagina(id); hechos++; idos.push(id); } catch { }
    }
    await this.refrescar(true);
    const fallos = ids.length - hechos;
    this.decir(fallos === 0 ? `borrados ${hechos}` : `⚠︎ ${fallos} no se pudieron borrar`, fallos > 0);
    await this.abrirOtraSiHaceFalta(idos);
    return hechos;
  }

  private async abrirOtraSiHaceFalta(borradas: string[]): Promise<void> {
    const abierta = this.sesion.id;
    if (!abierta || !borradas.includes(abierta)) return;
    const otra = this.paginas.find((p) => !borradas.includes(p.id));
    if (otra) await this.abrirPagina(otra.id, { sinGuardar: true });
    else await this.crearPaginaSinGuardar();
  }

  private async crearPaginaSinGuardar(): Promise<void> {
    await this.intentar(async () => {
      const p = await almacen.crear(NOMBRE_PAGINA, null);
      await this.refrescar(true);
      await this.abrirPagina(p.id, { sinGuardar: true });
    });
  }

  async borrarCarpeta(id: string): Promise<void> {
    const nombre = this.carpetas.find((c) => c.id === id)?.nombre ?? "la carpeta";
    const dentro = this.paginas.filter((p) => p.carpeta === id);
    let conLienzos = false;
    if (dentro.length) {
      const n = dentro.length;
      const lista = dentro.slice(0, 8).map((p) => `· ${p.nombre}`).join("\n") + (n > 8 ? `\n· …y ${n - 8} más` : "");
      const r = await confirmar(this.vista.modal, {
        titulo: `«${nombre}» tiene ${n} ${n === 1 ? "lienzo" : "lienzos"}`,
        cuerpo: lista,
        botones: [
          { texto: `Borrar carpeta y ${n} ${n === 1 ? "lienzo" : "lienzos"}`, valor: "todo", peligro: true },
          { texto: "Solo la carpeta", valor: "carpeta" },
          { texto: "Cancelar", valor: "cancelar" },
        ],
        alCancelar: "cancelar",
        testid: "dialogo-borrar-carpeta",
      });
      if (r === "todo") conLienzos = true;
      else if (r !== "carpeta") return;
    }
    await this.intentar(async () => {
      const idos: string[] = [];
      if (conLienzos) for (const p of dentro) { try { await almacen.borrarPagina(p.id); idos.push(p.id); } catch { } }
      await almacen.borrarCarpeta(id);
      await this.refrescar(true);
      this.decir("carpeta borrada");
      await this.abrirOtraSiHaceFalta(idos);
    });
  }


  decir(texto: string, error = false): void {
    const detail = { texto, error, manejado: false };
    window.dispatchEvent(new CustomEvent("sfmap:decir", { detail }));
    if (!detail.manejado && error && texto) mostrarAviso(this.vista.modal, texto, true);
  }

  private async intentar<T>(f: () => Promise<T>): Promise<T | null> {
    try { return await f(); } catch (e) {
      this.decir(`⚠︎ ${mensaje(e)}`, true);
      void this.refrescar();
      return null;
    }
  }
}

function mensaje(e: unknown): string {
  if (e instanceof ErrorBiblioteca) return e.message;
  if (e instanceof Error) return e.message;
  if (e && typeof e === "object" && "mensaje" in e) return String((e as { mensaje: unknown }).mensaje);
  return String(e);
}
