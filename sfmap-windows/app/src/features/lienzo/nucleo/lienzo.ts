import { conElementos, el, elementos as elementosDe, type Documento, type Elemento } from "../../modelo";
import { esMac } from "../../plataforma";
import { Camara } from "./camara";
import { DocumentoVivo, deshacerEnrutado, type Comando } from "./comandos";
import {
  casa, clasificarRueda, deltaEnPx, deltaPellizcoMac, factorRueda, modificadores, normalizarInclinacion, normalizarPresion, parsearCombo,
  type Dispositivo, type EventoPuntero, type EventoRueda, type EventoTecla, type Muestra,
} from "./entrada";
import { unionDe, type Punto, type Rect } from "./geometria";
import { cajaVisual, conCentroEn, elegir, elegirTodos, type OpcionesHit } from "./hittest";
import { CacheImagenes } from "./imagenes";
import {
  alCambiarRegistro, herramientaDe, listarAtajos, listarGestos, listarHerramientas, registrarHerramienta,
  type Atajo, type Captura, type DeshacerDeFoco, type Herramienta,
} from "./registro";
import { dibujarEscena, dibujarSuperposicion, type Escena, type EstadisticasCuadro } from "./render";
import { Seleccion } from "./seleccion";


export interface EventosLienzo {
  documento: (persistente: boolean) => void;
  seleccion: () => void;
  camara: () => void;
  herramienta: (id: string) => void;
  tema: () => void;
  tecla: (ev: EventoTecla) => void;
  pagina: (recarga: boolean) => void;
  cuadro: (st: EstadisticasCuadro) => void;
  salir: () => void;
  editando: (id: string | null) => void;
}

export interface OpcionesLienzo {
  tema?: unknown;
  colorFondo?: string;
}

const HERRAMIENTA_INICIAL = "seleccionar";

const esEditable = (t: EventTarget | null) => {
  const n = t as HTMLElement | null;
  return !!n && (n.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(n.tagName ?? ""));
};

export class Lienzo {
  readonly canvas: HTMLCanvasElement;
  readonly contenedor: HTMLElement;
  readonly camara = new Camara();
  readonly seleccion = new Seleccion();
  readonly documentoVivo = new DocumentoVivo();
  readonly imagenes: CacheImagenes;

  private ctx: CanvasRenderingContext2D;
  private base: Documento = { schemaVersion: 4, elements: [] };
  private oyentes: { [K in keyof EventosLienzo]?: Set<EventosLienzo[K]> } = {};
  private pendiente = 0;
  private dpr = 1;
  private _tema: unknown;
  private colorFondo: string | undefined;
  private _herramienta = HERRAMIENTA_INICIAL;
  private _editandoId: string | null = null;
  private captura: { c: Captura; id: number } | null = null;
  private cursorHover: string | null = null;
  private cursorForzado: string | null = null;
  private presionPrevia = new Map<number, number>();
  private contacto = new Map<number, number>();
  private _puntero: { pantalla: Punto; mundo: Punto } | null = null;
  private pulsadas = new Set<string>();
  private ctrlFisico = false;
  private soltarPendiente = new Map<string, Atajo>();
  private focos: DeshacerDeFoco[] = [];
  private _estadisticas: EstadisticasCuadro | null = null;
  private limpiezas: (() => void)[] = [];
  private viva: CanvasRenderingContext2D | null = null;
  private vivo: string | null = null;
  private ocultarViva = false;

  constructor(canvas: HTMLCanvasElement, op: OpcionesLienzo = {}) {
    this.canvas = canvas;
    this._tema = op.tema;
    this.colorFondo = op.colorFondo;
    const ctx = canvas.getContext("2d");
    if (!ctx) throw new Error("El WebView no entrego un contexto 2D para el lienzo");
    this.ctx = ctx;

    const cont = document.createElement("div");
    cont.className = "lienzo-contenedor";
    cont.dataset.testid = "lienzo";
    Object.assign(cont.style, { position: "fixed", inset: "0", overflow: "hidden" });
    canvas.parentElement?.insertBefore(cont, canvas);
    cont.appendChild(canvas);
    Object.assign(canvas.style, { width: "100%", height: "100%", touchAction: "none", outline: "none" });
    canvas.tabIndex = 0;
    canvas.setAttribute("role", "application");
    canvas.setAttribute("aria-label", "Lienzo");
    this.contenedor = cont;

    this.imagenes = new CacheImagenes(() => this.redibujar());
    if (!herramientaDe(HERRAMIENTA_INICIAL)) {
      registrarHerramienta({ id: HERRAMIENTA_INICIAL, nombre: "Seleccionar", tecla: "v", grupo: "puntero", orden: 0, cursor: "default", conservaSeleccion: true });
    }

    this.camara.alCambiar = () => { this.emitir("camara"); this.pedirCuadro(); if (this.vivo) this.pintarVivo(); };
    this.documentoVivo.alCambiar = (p) => {
      this.seleccion.filtrar((id) => this.documentoVivo.porId(id) !== undefined);
      this.emitir("documento", p);
      this.redibujar();
    };
    this.seleccion.on(() => { this.emitir("seleccion"); this.redibujar(); });
    this.limpiezas.push(alCambiarRegistro(() => this.redibujar()));

    this.cablearEntrada();
    const fuentes = () => this.redibujar();
    document.fonts?.addEventListener("loadingdone", fuentes);
    this.limpiezas.push(() => document.fonts?.removeEventListener("loadingdone", fuentes));
    const ro = new ResizeObserver(() => this.ajustarTamano());
    ro.observe(cont);
    this.limpiezas.push(() => ro.disconnect());
    this.ajustarTamano();
  }


  on<K extends keyof EventosLienzo>(ev: K, f: EventosLienzo[K]): () => void {
    const s = (this.oyentes[ev] ??= new Set() as never) as Set<EventosLienzo[K]>;
    s.add(f);
    return () => s.delete(f);
  }

  private emitir<K extends keyof EventosLienzo>(ev: K, ...args: Parameters<EventosLienzo[K]>): void {
    const s = this.oyentes[ev] as Set<(...a: Parameters<EventosLienzo[K]>) => void> | undefined;
    if (s) for (const f of s) f(...args);
  }


  get elementos(): readonly Elemento[] { return this.documentoVivo.elementos; }
  porId(id: string): Elemento | undefined { return this.documentoVivo.porId(id); }

  cargarDocumento(doc: Documento, op: { recarga?: boolean } = {}): void {
    const recarga = op.recarga ?? false;
    this.cancelarGesto();
    this.base = doc;
    this.documentoVivo.cargar(elementosDe(doc), recarga);
    if (recarga) this.seleccion.filtrar((id) => this.porId(id) !== undefined);
    else { this.seleccion.limpiar(); this.ponerEditando(null); }
    this.emitir("pagina", recarga);
    this.redibujar();
  }

  get documento(): Documento {
    return conElementos(this.base, [...this.elementos], this.camara.estado);
  }

  editar(etiqueta: string, fn: (els: readonly Elemento[]) => Elemento[]): boolean { return this.documentoVivo.editar(etiqueta, fn); }
  ejecutar(cmd: Comando<Elemento[]>): void { this.documentoVivo.ejecutar(cmd); }
  abrirGesto(): void { this.documentoVivo.abrirGesto(); }
  cerrarGesto(etiqueta: string): boolean { return this.documentoVivo.cerrarGesto(etiqueta); }
  volatil(fn: (els: readonly Elemento[]) => Elemento[]): void { this.documentoVivo.volatil(fn); }
  get zSiguiente(): number { return this.documentoVivo.zSiguiente; }

  deshacer(): string | null { return deshacerEnrutado(this.focos, this.documentoVivo); }
  rehacer(): string | null { return deshacerEnrutado(this.focos, this.documentoVivo, true); }
  get puedeDeshacer() { return this.documentoVivo.historial.puedeDeshacer; }
  get puedeRehacer() { return this.documentoVivo.historial.puedeRehacer; }
  registrarDeshacerDeFoco(f: DeshacerDeFoco): () => void {
    this.focos.push(f);
    return () => { this.focos = this.focos.filter((x) => x !== f); };
  }


  elementoEn(pMundo: Punto, op?: OpcionesHit): Elemento | null { return elegir(this.elementos, pMundo, this.camara.zoom, op); }
  elementosEn(pMundo: Punto, op?: OpcionesHit): Elemento[] { return elegirTodos(this.elementos, pMundo, this.camara.zoom, op); }
  elementosConCentroEn(r: Rect): Elemento[] { return conCentroEn(this.elementos, r); }
  cajaVisual(e: Elemento): Rect { return cajaVisual(e); }

  encuadrar(ids?: Iterable<string>): void {
    const set = ids ? new Set(ids) : this.seleccion.vacia ? null : new Set(this.seleccion.conjunto);
    const objetivo = set ? this.elementos.filter((e) => set.has(el.id(e))) : this.elementos;
    const r = unionDe(objetivo.map((e) => cajaVisual(e)));
    if (r) this.camara.encuadrar(r);
  }


  get tema(): unknown { return this._tema; }
  ponerTema(t: unknown): void { this._tema = t; this.emitir("tema"); this.redibujar(); }

  get editandoId(): string | null { return this._editandoId; }
  ponerEditando(id: string | null): void {
    if (id === this._editandoId) return;
    this._editandoId = id;
    this.emitir("editando", id);
    this.redibujar();
  }

  get herramienta(): string { return this._herramienta; }
  ponerHerramienta(id: string): void {
    if (id === this._herramienta) return;
    this.cancelarGesto();
    herramientaDe(this._herramienta)?.desactivar?.(this);
    this._herramienta = id;
    const h = herramientaDe(id);
    if (!h?.conservaSeleccion) this.seleccion.limpiar();
    h?.activar?.(this);
    this.emitir("herramienta", id);
    this.actualizarCursor();
    this.redibujar();
  }
  get herramientas(): Herramienta[] { return listarHerramientas(); }

  ponerCursor(css: string | null): void { this.cursorForzado = css; this.actualizarCursor(); }

  get puntero(): { pantalla: Punto; mundo: Punto } | null { return this._puntero; }
  teclaPulsada(codigo: string): boolean { return this.pulsadas.has(codigo); }
  get hayGesto(): boolean { return this.captura !== null; }

  cancelarGesto(): void {
    const c = this.captura;
    this.captura = null;
    this.terminarVivo();
    if (c) {
      try { c.c.cancelar?.(this); } finally {
        try { this.canvas.releasePointerCapture(c.id); } catch { }
      }
    }
    if (this.documentoVivo.gestoAbierto) this.documentoVivo.cancelarGesto();
    this.actualizarCursor();
  }

  get estadisticas(): EstadisticasCuadro | null { return this._estadisticas; }


  redibujar(): void {
    if (this.vivo) { this.pintarVivo(); return; }
    this.pedirCuadro();
  }

  private pedirCuadro(): void {
    if (this.pendiente) return;
    this.pendiente = requestAnimationFrame(() => { this.pendiente = 0; this.cuadro(); });
  }

  cuadro(): EstadisticasCuadro {
    const st = dibujarEscena(this.ctx, this.escena());
    if (this.ocultarViva && this.viva) { this.ocultarViva = false; this.viva.canvas.style.display = "none"; }
    this._estadisticas = st;
    this.emitir("cuadro", st);
    return st;
  }

  private escena(): Escena {
    return {
      elementos: this.elementos, camara: this.camara, dpr: this.dpr, tema: this._tema, detalle: true, exportando: false,
      editandoId: this._editandoId, imagenes: this.imagenes, porId: (id) => this.porId(id), redibujar: () => this.redibujar(),
      lienzo: this, colorFondo: this.colorFondo, omitir: this.vivo ?? undefined,
    };
  }

  private empezarVivo(id: string): void {
    if (!this.viva) {
      const c = document.createElement("canvas");
      Object.assign(c.style, { position: "absolute", inset: "0", width: "100%", height: "100%", pointerEvents: "none" });
      this.canvas.after(c);
      this.viva = c.getContext("2d", { desynchronized: true });
      if (!this.viva) { c.remove(); return; }
    }
    this.vivo = id;
    this.ocultarViva = false;
    this.viva.canvas.style.display = "";
    this.pintarVivo();
  }

  private pintarVivo(): void {
    const v = this.viva!, c = v.canvas;
    if (c.width !== this.canvas.width || c.height !== this.canvas.height) { c.width = this.canvas.width; c.height = this.canvas.height; }
    dibujarSuperposicion(v, this.escena(), this.vivo!);
  }

  private terminarVivo(): void {
    if (!this.vivo) return;
    this.vivo = null;
    this.ocultarViva = true;
    this.pedirCuadro();
  }

  private ajustarTamano(): void {
    const w = this.contenedor.clientWidth, h = this.contenedor.clientHeight;
    this.dpr = window.devicePixelRatio || 1;
    this.canvas.width = Math.max(1, Math.round(w * this.dpr));
    this.canvas.height = Math.max(1, Math.round(h * this.dpr));
    this.camara.tamano(w, h);
  }


  private escuchar<K extends keyof HTMLElementEventMap>(t: HTMLElement | Window, tipo: K, f: (e: HTMLElementEventMap[K]) => void, op?: AddEventListenerOptions) {
    t.addEventListener(tipo, f as EventListener, op);
    this.limpiezas.push(() => t.removeEventListener(tipo, f as EventListener, op));
  }

  private cablearEntrada(): void {
    const c = this.canvas;
    this.escuchar(c, "pointerdown", (e) => this.alPulsar(e));
    this.escuchar(c, "pointermove", (e) => this.alMover(e));
    this.escuchar(c, "pointerup", (e) => this.alSoltar(e, "soltar"));
    this.escuchar(c, "pointercancel", (e) => this.alSoltar(e, "cancelar"));
    this.escuchar(c, "pointerleave", () => {
      if (this.captura) return;
      this._puntero = null;
      for (const g of listarGestos()) g.salir?.(this);
      this.emitir("salir");
    });
    const finContacto = (e: PointerEvent) => { this.contacto.delete(e.pointerId); this.presionPrevia.delete(e.pointerId); };
    this.escuchar(window, "pointerup", finContacto);
    this.escuchar(window, "pointercancel", finContacto);
    this.escuchar(c, "contextmenu", (e) => e.preventDefault());
    this.escuchar(c, "wheel", (e) => this.alRueda(e), { passive: false });
    this.escuchar(window, "keydown", (e) => this.alTecla(e, "bajar"));
    this.escuchar(window, "keyup", (e) => this.alTecla(e, "subir"));
    this.escuchar(window, "blur", () => {
      this.cancelarGesto();
      for (const [, a] of this.soltarPendiente) a.alSoltar?.(this.teclaVacia(), this);
      this.soltarPendiente.clear();
      this.pulsadas.clear();
      this.ctrlFisico = false;
    });
  }

  private muestra(pe: PointerEvent, previa: number | null, botones: number): Muestra {
    const r = this.canvas.getBoundingClientRect();
    const pantalla = { x: pe.clientX - r.left, y: pe.clientY - r.top };
    return {
      pantalla,
      mundo: this.camara.aMundo(pantalla),
      presion: normalizarPresion(pe.pressure, botones, previa),
      inclinacion: normalizarInclinacion(pe.pointerType, pe.tiltX, pe.tiltY),
      tiempo: pe.timeStamp,
    };
  }

  private evento(pe: PointerEvent, tipo: EventoPuntero["tipo"]): EventoPuntero {
    let botones = 0;
    if (tipo === "pulsar") { botones = pe.buttons; this.contacto.set(pe.pointerId, pe.buttons); }
    else if (tipo === "mover") {
      const c = this.contacto.get(pe.pointerId);
      if (c !== undefined && pe.buttons > 0) this.contacto.set(pe.pointerId, pe.buttons);
      botones = pe.buttons || c || 0;
    } else this.contacto.delete(pe.pointerId);
    let previa = this.presionPrevia.get(pe.pointerId) ?? null;
    const crudas = tipo === "mover" && typeof pe.getCoalescedEvents === "function" ? pe.getCoalescedEvents() : [];
    const muestras: Muestra[] = [];
    for (const x of crudas.length ? crudas : [pe]) {
      const m = this.muestra(x, previa, botones);
      if (botones > 0) previa = m.presion;
      muestras.push(m);
    }
    const fin = muestras[muestras.length - 1];
    const presion = botones > 0 ? fin.presion : previa ?? 0;
    if (botones > 0) this.presionPrevia.set(pe.pointerId, fin.presion);
    else this.presionPrevia.delete(pe.pointerId);
    return {
      ...fin, presion, tipo, boton: pe.button, botones, mods: modificadores(pe),
      dispositivo: (pe.pointerType || "mouse") as Dispositivo, presionReal: pe.pointerType === "pen",
      idPuntero: pe.pointerId, muestras, original: pe,
    };
  }

  private alPulsar(pe: PointerEvent): void {
    this.canvas.focus({ preventScroll: true });
    if (this.captura) return;
    const ev = this.evento(pe, "pulsar");
    this._puntero = { pantalla: ev.pantalla, mundo: ev.mundo };
    const gestos = listarGestos();
    const h = herramientaDe(this._herramienta);
    let c: Captura | null | undefined = null;
    for (const g of gestos) if (g.prioridad > 0 && (c = g.pulsar?.(ev, this))) break;
    if (!c) c = h?.pulsar?.(ev, this);
    if (!c) for (const g of gestos) if (g.prioridad <= 0 && (c = g.pulsar?.(ev, this))) break;
    if (c) {
      this.captura = { c, id: pe.pointerId };
      if (c.vivo) this.empezarVivo(c.vivo);
      try { this.canvas.setPointerCapture(pe.pointerId); } catch { }
      pe.preventDefault();
    }
    this.actualizarCursor();
  }

  private alMover(pe: PointerEvent): void {
    const ev = this.evento(pe, "mover");
    this._puntero = { pantalla: ev.pantalla, mundo: ev.mundo };
    if (this.captura) {
      if (pe.pointerId === this.captura.id) this.captura.c.mover?.(ev, this);
      return;
    }
    let cur: string | null | undefined = null;
    const gestos = listarGestos();
    for (const g of gestos) if (g.prioridad > 0 && (cur = g.sobrevolar?.(ev, this))) break;
    if (!cur) cur = herramientaDe(this._herramienta)?.sobrevolar?.(ev, this);
    if (!cur) for (const g of gestos) if (g.prioridad <= 0 && (cur = g.sobrevolar?.(ev, this))) break;
    if ((cur ?? null) !== this.cursorHover) { this.cursorHover = cur ?? null; this.actualizarCursor(); }
  }

  private alSoltar(pe: PointerEvent, tipo: "soltar" | "cancelar"): void {
    const cap = this.captura;
    if (!cap || cap.id !== pe.pointerId) { this.presionPrevia.delete(pe.pointerId); return; }
    const ev = this.evento(pe, tipo);
    this.captura = null;
    this.terminarVivo();
    try {
      if (tipo === "soltar") cap.c.soltar?.(ev, this);
      else { cap.c.cancelar?.(this); if (this.documentoVivo.gestoAbierto) this.documentoVivo.cancelarGesto(); }
    } finally {
      try { this.canvas.releasePointerCapture(pe.pointerId); } catch { }
      this.actualizarCursor();
    }
  }

  private alRueda(we: WheelEvent): void {
    we.preventDefault();
    const r = this.canvas.getBoundingClientRect();
    const pantalla = { x: we.clientX - r.left, y: we.clientY - r.top };
    const dx = deltaEnPx(we.deltaX, we.deltaMode, this.camara.alto);
    const dyRueda = deltaEnPx(we.deltaY, we.deltaMode, this.camara.alto);
    const clase = esMac() ? clasificarRueda(we.metaKey || we.ctrlKey, we.metaKey, dyRueda) : clasificarRueda(we.ctrlKey, this.ctrlFisico, dyRueda);
    const dy = esMac() && clase === "pellizco" ? deltaPellizcoMac(dyRueda) : dyRueda;
    const ev: EventoRueda = {
      clase, dx, dy, factor: factorRueda(clase, dy), pantalla, mundo: this.camara.aMundo(pantalla),
      mods: modificadores(we), original: we,
    };
    for (const g of listarGestos()) if (g.rueda?.(ev, this)) return;
  }

  private teclaVacia(): EventoTecla {
    return { tipo: "subir", tecla: "", codigo: "", mods: { ctrl: false, shift: false, alt: false, meta: false }, repetida: false, enCampo: false, original: null };
  }

  private atajosVigentes(): Atajo[] {
    const extra: Atajo[] = listarHerramientas().filter((h) => h.tecla).map((h) => ({
      id: `herramienta:${h.id}`, combo: h.tecla as string, prioridad: -100, repetir: false,
      accion: (_ev, l) => l.ponerHerramienta(h.id),
    }));
    return [...listarAtajos(), ...extra].sort((a, b) => (b.prioridad ?? 0) - (a.prioridad ?? 0));
  }

  private alTecla(ke: KeyboardEvent, tipo: "bajar" | "subir"): void {
    if (ke.key === "Control") this.ctrlFisico = tipo === "bajar";
    if (tipo === "bajar") this.pulsadas.add(ke.code); else this.pulsadas.delete(ke.code);
    const ev: EventoTecla = {
      tipo, tecla: ke.key, codigo: ke.code, mods: modificadores(ke), repetida: ke.repeat,
      enCampo: esEditable(ke.target), original: ke,
    };
    if (tipo === "subir") {
      const a = this.soltarPendiente.get(ke.code);
      if (a) { this.soltarPendiente.delete(ke.code); a.alSoltar?.(ev, this); }
      return;
    }
    this.emitir("tecla", ev);
    const candidatos = this.atajosVigentes().filter((a) =>
      (!ev.enCampo || a.enCampos) && (!ev.repetida || a.repetir !== false) && (a.cuando?.(this) ?? true));
    for (const porCodigo of [false, true]) {
      for (const a of candidatos) {
        const combos = (Array.isArray(a.combo) ? a.combo : [a.combo]).map(parsearCombo);
        if (!combos.some((c) => casa(c, ev, porCodigo))) continue;
        if (a.accion(ev, this) === false) continue;
        ke.preventDefault();
        if (a.alSoltar) this.soltarPendiente.set(ke.code, a);
        return;
      }
    }
  }

  private actualizarCursor(): void {
    const css = this.captura?.c.cursor ?? this.cursorForzado ?? this.cursorHover ?? herramientaDe(this._herramienta)?.cursor ?? "default";
    if (this.canvas.style.cursor !== css) this.canvas.style.cursor = css;
  }

  destruir(): void {
    if (this.pendiente) cancelAnimationFrame(this.pendiente);
    for (const f of this.limpiezas.splice(0)) f();
  }
}
