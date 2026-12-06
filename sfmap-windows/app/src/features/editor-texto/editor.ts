import type { Lienzo } from "../lienzo";
import type { Elemento, EstiloTexto } from "../modelo";
import { fuenteCss } from "../pintor-texto";
import { colorTextoBloque, temaDe } from "../tema";
import { campoEditable, campoTextarea, type Campo } from "./campo";
import { claseDe, HistorialTexto, type ClaseCambio } from "./historial";
import { decidirEnter, type ConfigEditor } from "./texto";


function letra(est: EstiloTexto): Partial<CSSStyleDeclaration> {
  const kern = est.letterSpacing ?? 0;
  return {
    font: fuenteCss(est.family, est.weight, est.size, est.italic === true),
    lineHeight: "normal",
    letterSpacing: `${kern}px`,
    fontKerning: kern === 0 ? "none" : "normal",
  };
}

export interface Cierre { guardar: boolean; texto: string }

export class EditorTexto {
  readonly id: string;
  readonly caja: HTMLDivElement;
  readonly campo: Campo;
  readonly historial: HistorialTexto;
  private cerrado = false;
  private componiendo = false;
  private claseForzada: ClaseCambio | null = null;
  private temaPintado: unknown;
  private quitar: (() => void)[] = [];

  constructor(private l: Lienzo, e: Elemento, private cfg: ConfigEditor, private alCerrar: (c: Cierre) => void) {
    this.id = String(e.id);
    const caja = document.createElement("div");
    caja.dataset.testid = "editor-texto";
    Object.assign(caja.style, {
      position: "absolute", left: "0", top: "0", transformOrigin: "0 0", boxSizing: "border-box",
      width: `${cfg.caja.width}px`, height: `${cfg.caja.height}px`, display: "flex", flexDirection: "column",
      justifyContent: cfg.centraVertical ? "center" : "flex-start", overflow: cfg.centraVertical ? "hidden" : "visible",
      background: "transparent", zIndex: "5",
    });
    this.caja = caja;

    let nodo: HTMLElement;
    if (cfg.tarjeta) {
      const d = document.createElement("div");
      d.contentEditable = "true";
      const t = cfg.tarjeta;
      this.campo = campoEditable(d, { fuente: (i) => letra(i === 0 ? t.titulo : t.item) });
      nodo = d;
    } else {
      const t = document.createElement("textarea");
      t.rows = 1;
      t.wrap = "soft";
      t.style.resize = "none";
      this.campo = campoTextarea(t);
      nodo = t;
    }
    nodo.dataset.testid = "editor-texto-campo";
    nodo.setAttribute("aria-label", "Editar texto");
    nodo.spellcheck = false;
    nodo.setAttribute("autocorrect", "off");
    nodo.setAttribute("autocapitalize", "off");
    Object.assign(nodo.style, {
      ...letra(cfg.estilo), border: "0", outline: "none", margin: "0", padding: "0", background: "transparent",
      width: "100%", boxSizing: "border-box", textAlign: cfg.alineacion, whiteSpace: "pre-wrap", overflowWrap: "break-word",
      overflow: "hidden", flex: "0 0 auto", display: "block",
    });
    caja.appendChild(nodo);
    const inicial = { valor: cfg.texto, ini: cfg.texto.length, fin: cfg.texto.length };
    this.campo.poner(inicial);
    this.historial = new HistorialTexto({ ...this.campo.leer(), ini: inicial.ini, fin: inicial.fin });
    this.cablear(nodo);
    this.actualizarTema();
    l.contenedor.appendChild(caja);
    this.acomodar();
    this.actualizarCamara();
  }

  get abierto(): boolean { return !this.cerrado; }
  get nodo(): HTMLElement { return this.campo.nodo; }
  texto(): string { return this.campo.leer().valor; }

  enfocar(): void {
    this.nodo.focus({ preventScroll: true });
    const s = this.historial.estado;
    this.campo.poner(s);
  }

  actualizarCamara(): void {
    const c = this.l.camara;
    const z = c.zoom;
    const x = (this.cfg.caja.x - c.x) * z + c.ancho / 2;
    const y = (this.cfg.caja.y - c.y) * z + c.alto / 2;
    this.caja.style.transform = `translate(${x}px, ${y}px) scale(${z})`;
  }

  actualizarTema(): void {
    const t = temaDe(this.l.tema);
    this.temaPintado = this.l.tema;
    const e = this.l.porId(this.id);
    this.nodo.style.color = e ? colorTextoBloque(e, t) : t.tituloTexto;
    this.nodo.style.caretColor = t.acento;
  }

  temaCambio(): boolean { return this.l.tema !== this.temaPintado; }

  deshacer(): void { const s = this.historial.deshacer(); if (s) this.ponerEstado(s); }
  rehacer(): void { const s = this.historial.rehacer(); if (s) this.ponerEstado(s); }

  cerrar(guardar: boolean): void {
    if (this.cerrado) return;
    this.cerrado = true;
    const texto = this.texto();
    for (const q of this.quitar.splice(0)) q();
    this.caja.remove();
    this.alCerrar({ guardar, texto });
  }

  private ponerEstado(s: { valor: string; ini: number; fin: number }): void {
    this.campo.poner(s);
    this.acomodar();
  }

  private acomodar(): void {
    const n = this.nodo;
    if (n instanceof HTMLTextAreaElement) {
      n.style.height = "0px";
      const h = n.scrollHeight;
      n.style.height = `${this.cfg.centraVertical ? Math.min(h, this.cfg.caja.height) : Math.max(h, this.cfg.caja.height)}px`;
    } else {
      n.style.maxHeight = this.cfg.centraVertical ? `${this.cfg.caja.height}px` : "";
      n.style.minHeight = this.cfg.centraVertical ? "" : `${this.cfg.caja.height}px`;
    }
  }

  private cablear(n: HTMLElement): void {
    const on = <K extends keyof HTMLElementEventMap>(t: HTMLElement | Document, tipo: K, f: (ev: HTMLElementEventMap[K]) => void) => {
      t.addEventListener(tipo, f as EventListener);
      this.quitar.push(() => t.removeEventListener(tipo, f as EventListener));
    };
    on(n, "keydown", (k) => this.tecla(k));
    on(n, "beforeinput", (ev) => {
      const t = (ev as InputEvent).inputType;
      if (t.startsWith("format")) { ev.preventDefault(); return; }
      if (t === "historyUndo" || t === "historyRedo") { ev.preventDefault(); t === "historyUndo" ? this.deshacer() : this.rehacer(); }
    });
    on(n, "compositionstart", () => { this.componiendo = true; });
    on(n, "compositionend", () => { this.componiendo = false; this.alCambiar("otro"); });
    on(n, "input", (ev) => {
      const ie = ev as InputEvent;
      if (ie.isComposing || this.componiendo) return;
      this.alCambiar(this.claseForzada ?? claseDe(ie.inputType ?? "", ie.data ?? null));
    });
    on(n, "paste", (ev) => {
      if (n instanceof HTMLTextAreaElement) return;
      ev.preventDefault();
      const t = (ev as ClipboardEvent).clipboardData?.getData("text/plain") ?? "";
      if (t) { this.claseForzada = "otro"; this.campo.insertar(t.replace(/\r\n?/g, "\n")); this.claseForzada = null; }
    });
    on(document as unknown as HTMLElement, "selectionchange", () => {
      if (document.activeElement !== n || this.componiendo) return;
      this.historial.seleccion(this.campo.leer());
    });
  }

  private alCambiar(clase: ClaseCambio): void {
    this.campo.normalizar();
    this.historial.cambio(this.campo.leer(), clase);
    this.acomodar();
  }

  private tecla(k: KeyboardEvent): void {
    if (k.isComposing || this.componiendo) return;
    if (k.key === "Enter") {
      k.preventDefault();
      k.stopPropagation();
      const accion = decidirEnter(this.cfg.multilinea, { ctrl: k.ctrlKey || k.metaKey, shift: k.shiftKey });
      if (accion === "salto") this.campo.insertar("\n");
      else this.cerrar(true);
      return;
    }
    if (k.key === "Escape") { k.preventDefault(); k.stopPropagation(); this.cerrar(false); return; }
    if (k.key === "Tab" && !k.ctrlKey && !k.altKey && !k.metaKey) { k.preventDefault(); this.campo.insertar("\t"); }
  }
}
