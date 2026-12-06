import { htmlEmbebidoDe, marco, type LecturaHtml } from "../html-embebido";
import type { Lienzo } from "../lienzo";
import { el } from "../modelo";
import { panelDocumentoDe, type PanelDocumento } from "../panel-documento";

const ESPERA_LECTURA_MS = 1500;

export function ordenado(v: unknown): string {
  if (Array.isArray(v)) return `[${v.map(ordenado).join(",")}]`;
  if (v && typeof v === "object") {
    const o = v as Record<string, unknown>;
    return `{${Object.keys(o).filter((k) => o[k] !== undefined).sort().map((k) => `${JSON.stringify(k)}:${ordenado(o[k])}`).join(",")}}`;
  }
  return JSON.stringify(v ?? null);
}

class LectorPanel {
  private src = "";
  private estado: "cargando" | "listo" = "cargando";
  private inicio = 0;
  private cargaMs: number | null = null;
  private url = "";
  private n = 0;
  private espera: { id: number; fin: (vista?: unknown, error?: string) => void } | null = null;
  private ultima: unknown = {};

  constructor(private panel: PanelDocumento) {
    window.addEventListener("message", this.alMensaje);
    this.observador.observe(panel.vista.marco, { attributes: true, attributeFilter: ["src"] });
  }

  private observador = new MutationObserver(() => this.mirarSrc());

  quitar(): void { window.removeEventListener("message", this.alMensaje); this.observador.disconnect(); }

  private mirarSrc(): boolean {
    const s = this.panel.vista.marco.src;
    if (s === this.src) return false;
    this.src = s;
    this.estado = "cargando";
    this.inicio = performance.now();
    this.cargaMs = null;
    this.url = s;
    this.ultima = {};
    return true;
  }

  private alMensaje = (ev: MessageEvent) => {
    if (ev.source !== this.panel.vista.marco.contentWindow || typeof ev.data !== "object" || ev.data === null || ev.data.sfmapHtml !== 1) return;
    const m = ev.data as { tipo?: string; url?: string; id?: number; vista?: unknown; error?: string };
    const sinInicio = this.mirarSrc();
    if (m.tipo === "listo") { this.estado = "listo"; this.cargaMs = sinInicio ? null : performance.now() - this.inicio; }
    else if (m.tipo === "url" && typeof m.url === "string") this.url = m.url;
    else if (m.tipo === "lectura" && this.espera && m.id === this.espera.id) this.espera.fin(m.vista, m.error);
  };

  leer(fin: (r: LecturaHtml) => void): void {
    if (this.espera) return;
    this.mirarSrc();
    const doc = this.panel.docHtml;
    const base: LecturaHtml = { estado: this.estado, archivo: doc?.archivo ?? "", sha256: doc?.sha256 ?? "", url: this.url };
    if (this.cargaMs !== null) base.carga_ms = Math.trunc(this.cargaMs);
    const w = this.panel.vista.marco.contentWindow;
    if (this.estado !== "listo" || !w) { fin(base); return; }
    const id = ++this.n;
    const reloj = setTimeout(() => this.espera?.fin(undefined, "El HTML no respondió a la lectura"), ESPERA_LECTURA_MS);
    this.espera = {
      id,
      fin: (vista, error) => {
        clearTimeout(reloj);
        this.espera = null;
        if (typeof vista === "object" && vista !== null) this.ultima = vista;
        base.vista = this.ultima;
        if (error) base.error_lectura = error;
        fin(base);
      },
    };
    w.postMessage({ sfmapHtml: "leer", id }, "*");
  }
}

export class PublicadorDocumento {
  private ultimo: string | null = null;
  private lectorPanel: LectorPanel | null = null;

  constructor(private lienzo: Lienzo, private paginaActual: () => string | null, private escribir: (dato: Record<string, unknown>) => void) {}

  private llave(): string | null {
    const panel = panelDocumentoDe(this.lienzo);
    if (panel?.abierto && panel.esHtml) return `panel:${panel.ruta ?? ""}`;
    const v = htmlEmbebidoDe(this.lienzo)?.vista;
    return v?.visible ? `embed:${v.elementoID ?? ""}:${v.ruta ?? ""}` : null;
  }

  publicar(pagina: string): void {
    const panel = panelDocumentoDe(this.lienzo);
    const control = htmlEmbebidoDe(this.lienzo);
    const enPanel = !!(panel?.abierto && panel.esHtml);
    const llave = this.llave();
    const visible = llave !== null;
    const guardar = (lectura: Record<string, unknown>) => {
      if (this.llave() !== llave || this.paginaActual() !== pagina) return;
      const dato: Record<string, unknown> = { ...lectura, visible, page_id: pagina };
      if (visible) {
        dato.modo = enPanel ? "lateral" : "embebido";
        dato.ruta = enPanel ? panel!.ruta : control?.vista.ruta ?? null;
        if (enPanel) dato.ancho_panel = Math.trunc(panel!.ancho);
        else {
          const v = control!.vista;
          dato.elemento_id = v.elementoID;
          dato.interactivo = v.interactivo;
          const e = v.elementoID ? this.lienzo.porId(v.elementoID) : undefined;
          if (e) {
            const c = this.lienzo.camara;
            const m = marco({ x: el.x(e), y: el.y(e), width: el.ancho(e), height: el.alto(e) }, { x: c.x, y: c.y, zoom: c.zoom, ancho: c.ancho, alto: c.alto });
            dato.marco = { x: m.x, y: m.y, ancho: m.width, alto: m.height };
          }
        }
      }
      const contenido = ordenado(dato);
      if (contenido === this.ultimo) return;
      this.ultimo = contenido;
      this.escribir({ ...dato, ts: new Date().toISOString().replace(/\.\d{3}Z$/, "Z") });
    };
    if (panel && !this.lectorPanel) this.lectorPanel = new LectorPanel(panel);
    if (enPanel && this.lectorPanel) this.lectorPanel.leer(guardar);
    else if (visible && control) control.leerEstado(guardar);
    else guardar({});
  }

  quitar(): void { this.lectorPanel?.quitar(); }
}
