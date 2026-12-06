import {
  anchoDesde, anchoHtml, escalar, esHtml, guardarAnchoDoc, guardarAnchoHtml, guardarEscalaDoc, leerAnchoDoc, leerAnchoHtml, leerEscalaDoc,
  type DocResuelto,
} from "../documentos";
import { ligaDesdeHtml } from "../html-embebido";
import type { Lienzo } from "../lienzo";
import { esMac } from "../plataforma";
import { temaDe } from "../tema";
import { guardarActivos, leerActivos } from "./activos";
import { analizar } from "./markdown";
import { renderizar } from "./render";
import { VistaPanel } from "./vista";

export interface DepsPanel {
  leerTexto(ruta: string): Promise<string>;
  abrirHtml(ruta: string): Promise<DocResuelto>;
}

export type CambioPanel = "activos" | "abierto" | "ancho" | "escala";

const nombreDe = (ruta: string) => ruta.split("#")[0].split("/").filter(Boolean).pop() ?? ruta;
const carpetaDe = (relativa: string) => (relativa.includes("/") ? relativa.slice(0, relativa.lastIndexOf("/")) : "");

function partesUrl(url: string | null): { origen: string; token: string } | null {
  if (!url) return null;
  try {
    const u = new URL(url);
    return { origen: `${u.protocol}//${u.host}`, token: u.pathname.split("/")[1] ?? "" };
  } catch { return null; }
}

export class PanelDocumento {
  readonly vista: VistaPanel;
  private _activos = leerActivos();
  private _abierto = false;
  private _ancho = leerAnchoDoc();
  private _escala = leerEscalaDoc();
  private _esHtml = false;
  private _htmlEscala = 1;
  private docActual: string | null = null;
  private contenido: { md: string; nombre: string; origen: string } | null = null;
  private doc: DocResuelto | null = null;
  private generacion = 0;
  private temaVisto: unknown;
  private puntero: { x: number; y: number } | null = null;
  private oyentes = new Set<(c: CambioPanel) => void>();
  private quitar: (() => void)[] = [];

  constructor(private lienzo: Lienzo, private deps: DepsPanel, private alLiga: (liga: string) => void) {
    this.vista = new VistaPanel(lienzo.contenedor, {
      alCerrar: () => this.cerrar(),
      alRecargar: () => { if (this.docActual) void this.mostrarHtml(this.docActual); },
      alLiga: (liga) => this.alLiga(liga),
      alArrastrar: (x) => this.arrastrar(x),
    });
    this.temaVisto = lienzo.tema;
    this.vista.ponerTema(temaDe(lienzo.tema));

    const en = <K extends keyof WindowEventMap>(tipo: K, f: (e: WindowEventMap[K]) => void, op: AddEventListenerOptions = { capture: true }) => {
      window.addEventListener(tipo, f, op);
      this.quitar.push(() => window.removeEventListener(tipo, f, op));
    };
    en("pointermove", (e) => { this.puntero = { x: e.clientX, y: e.clientY }; }, { capture: true, passive: true });
    en("pointerdown", (e) => { this.puntero = { x: e.clientX, y: e.clientY }; }, { capture: true, passive: true });
    en("keydown", (e) => this.alTecla(e));
    en("resize", () => this.colocar(), { capture: false });
    en("message", (e) => this.alMensaje(e), { capture: false });
    this.quitar.push(lienzo.on("cuadro", () => {
      if (lienzo.tema === this.temaVisto) return;
      this.temaVisto = lienzo.tema;
      this.vista.ponerTema(temaDe(lienzo.tema));
      this.refrescar();
    }));
    const fuentes = () => { if (this._abierto && !this._esHtml) this.refrescar(true); };
    document.fonts?.addEventListener("loadingdone", fuentes);
    this.quitar.push(() => document.fonts?.removeEventListener("loadingdone", fuentes));
  }

  get activos(): boolean { return this._activos; }
  get abierto(): boolean { return this._abierto; }
  get ancho(): number { return this._ancho; }
  get escala(): number { return this._esHtml ? this._htmlEscala : this._escala; }
  get esHtml(): boolean { return this._esHtml; }
  get ruta(): string | null { return this.docActual; }
  get docHtml(): { archivo: string; sha256: string } | null {
    return this._esHtml && this.doc ? { archivo: this.doc.archivo, sha256: this.doc.sha256 ?? "" } : null;
  }

  alCambiar(f: (c: CambioPanel) => void): () => void { this.oyentes.add(f); return () => this.oyentes.delete(f); }
  private avisar(c: CambioPanel): void { for (const f of [...this.oyentes]) f(c); }

  ponerActivos(v: boolean): void {
    this._activos = v;
    guardarActivos(v);
    if (!v) this.cerrar();
    this.avisar("activos");
  }

  async abrirDoc(ruta: string): Promise<boolean> {
    if (!this._activos) return false;
    const eraHtml = this._esHtml;
    if (esHtml(ruta) && (!eraHtml || !this._abierto)) this._ancho = leerAnchoHtml(window.innerWidth);
    else if (eraHtml && !esHtml(ruta)) this._ancho = leerAnchoDoc();
    this.contenido = null;
    this._abierto = true;
    this.colocar();
    const ok = await (esHtml(ruta) ? this.mostrarHtml(ruta) : this.mostrarMarkdown(ruta));
    this.decir(ok ? `doc · ${ruta}` : `⚠︎ no encontré ${ruta}`, !ok);
    return ok;
  }

  abrirContenido(md: string, nombre: string, origen: string): boolean {
    if (!this._activos) return false;
    this.generacion++;
    this.modoHtml(false);
    this.docActual = null;
    this.contenido = { md, nombre, origen };
    this._abierto = true;
    this.vista.ponerCabecera(nombre, origen);
    this.pintar(false);
    this.colocar();
    return true;
  }

  cerrar(): void {
    this.generacion++;
    this._abierto = false;
    this.colocar();
  }

  escalarTexto(paso: number): void {
    if (this._esHtml) {
      this._htmlEscala = paso === 0 ? 1 : Math.min(2, Math.max(0.5, Math.round((this._htmlEscala + paso * 0.1) * 100) / 100));
      this.aplicarZoomHtml();
    } else {
      this._escala = escalar(this._escala, paso);
      guardarEscalaDoc(this._escala);
      this.refrescar(true);
    }
    this.avisar("escala");
  }

  refrescar(conservar = false): void {
    if (this._esHtml || !this._abierto) return;
    this.pintar(conservar);
  }

  private async mostrarMarkdown(ruta: string): Promise<boolean> {
    const gen = ++this.generacion;
    this.modoHtml(false);
    this.docActual = ruta;
    this.vista.ponerCabecera(nombreDe(ruta), ruta);
    let md: string;
    try {
      md = await this.deps.leerTexto(ruta);
    } catch (e) {
      if (gen !== this.generacion) return false;
      const aviso = document.createElement("div");
      aviso.className = "sfd-vacio";
      aviso.textContent = `No encontré el documento.\n\n${ruta}\n\n${e instanceof Error ? e.message : String(e)}`;
      this.vista.ponerContenido(aviso);
      return false;
    }
    if (gen !== this.generacion) return false;
    this.contenido = { md, nombre: nombreDe(ruta), origen: ruta };
    this.pintar(false);
    return true;
  }

  private async mostrarHtml(ruta: string): Promise<boolean> {
    const gen = ++this.generacion;
    this.docActual = ruta;
    this.contenido = null;
    let doc: DocResuelto;
    try {
      doc = await this.deps.abrirHtml(ruta);
    } catch {
      if (gen !== this.generacion) return false;
      this.modoHtml(false);
      this.vista.ponerCabecera("No se pudo abrir el HTML", ruta);
      const aviso = document.createElement("div");
      aviso.className = "sfd-vacio";
      aviso.textContent = `No encontré un HTML local legible dentro del repositorio.\n\n${ruta}`;
      this.vista.ponerContenido(aviso);
      return false;
    }
    if (gen !== this.generacion) return false;
    this.doc = doc;
    this.modoHtml(true);
    this.vista.ponerCabecera(nombreDe(doc.relativa || ruta), "Abriendo documento…");
    this.vista.marco.src = doc.url ?? "about:blank";
    this.aplicarZoomHtml();
    return true;
  }

  private modoHtml(si: boolean): void {
    this._esHtml = si;
    this.vista.modoHtml(si);
    if (!si) { this.vista.marco.removeAttribute("src"); this.doc = null; }
  }

  private aplicarZoomHtml(): void {
    const z = this._htmlEscala;
    const m = this.vista.marco.style;
    m.width = `${100 / z}%`;
    m.height = `${100 / z}%`;
    m.transform = `scale(${z})`;
  }

  private pintar(conservar: boolean): void {
    const c = this.contenido;
    if (!c) return;
    const tema = temaDe(this.lienzo.tema);
    this.vista.ponerContenido(renderizar(analizar(c.md), { tema, escala: this._escala, ancho: this.vista.anchoCuerpo }), conservar);
  }

  private alMensaje(ev: MessageEvent): void {
    if (!this._esHtml || ev.source !== this.vista.marco.contentWindow || typeof ev.data !== "object" || ev.data === null || ev.data.sfmapHtml !== 1) return;
    const m = ev.data as { tipo: string; titulo?: string; href?: string };
    const ruta = this.docActual ?? "";
    if (m.tipo === "titulo") this.vista.titulo.textContent = m.titulo ?? "";
    else if (m.tipo === "listo") this.vista.ruta.firstElementChild!.textContent = `HTML local · ${ruta}`;
    else if (m.tipo === "liga" && typeof m.href === "string") {
      const p = partesUrl(this.doc?.url ?? null);
      const liga = p && this.doc ? ligaDesdeHtml(m.href, p.origen, p.token, carpetaDe(this.doc.relativa)) : null;
      if (liga) this.alLiga(liga);
    }
  }

  private alTecla(ke: KeyboardEvent): void {
    if (!this._abierto) return;
    const cmd = (esMac() ? ke.metaKey : ke.ctrlKey) && !ke.getModifierState("AltGraph");
    if (!cmd || !["+", "=", "-", "_", "0"].includes(ke.key) || !this.punteroSobrePanel()) return;
    ke.preventDefault();
    ke.stopImmediatePropagation();
    this.escalarTexto(ke.key === "0" ? 0 : ["+", "="].includes(ke.key) ? 1 : -1);
  }

  private punteroSobrePanel(): boolean {
    const p = this.puntero;
    if (!p) return false;
    const r = this.vista.panel.getBoundingClientRect();
    return p.x >= r.left && p.x <= r.right && p.y >= r.top && p.y <= r.bottom;
  }

  private arrastrar(xVentana: number): void {
    const raiz = window.innerWidth;
    if (this._esHtml) {
      this._ancho = anchoHtml(raiz - xVentana, raiz);
      guardarAnchoHtml(this._ancho);
    } else {
      const escalaUI = parseFloat(getComputedStyle(this.lienzo.contenedor).getPropertyValue("--sf-escala-ui")) || 1;
      this._ancho = anchoDesde(xVentana, raiz, escalaUI);
      guardarAnchoDoc(this._ancho);
    }
    this.colocar();
    this.avisar("ancho");
  }

  private colocar(): void {
    if (this._abierto && this._esHtml) this._ancho = anchoHtml(this._ancho, window.innerWidth);
    this.vista.ponerAncho(this._ancho);
    this.vista.mostrar(this._abierto);
    this.lienzo.contenedor.style.right = this._abierto ? `${this._ancho}px` : "0px";
    this.avisar("abierto");
  }

  private decir(texto: string, error: boolean): void {
    window.dispatchEvent(new CustomEvent("sfmap:decir", { detail: { texto, error, manejado: false, origen: "panel-documento" } }));
  }

  destruir(): void {
    for (const q of this.quitar) q();
    this.oyentes.clear();
    this.lienzo.contenedor.style.right = "0px";
    this.vista.destruir();
  }
}
