import type { Punto, Rect } from "../lienzo";
import { el, type Elemento } from "../modelo";
import { fuenteCss } from "../pintor-texto";
import type { DocResuelto, Recorte } from "../documentos";
import { ANCHO_LOGICO, CABECERA, altoLogico, rutaEmbed } from "./geometria";

export type EstadoHtml = "cerrado" | "cargando" | "listo" | "error";

export interface MensajeHtml {
  tipo: "titulo" | "listo" | "liga" | "escapar" | "url" | "lectura";
  titulo?: string; href?: string; url?: string; id?: number; vista?: unknown; error?: string;
}

export type LecturaHtml = Record<string, unknown>;

export interface PuertasVista {
  abrir: (ruta: string) => Promise<DocResuelto>;
  alCambiar: () => void;
  alSalirModo: () => void;
  destino?: HTMLElement;
  capturar?: (r: Recorte) => Promise<Uint8Array>;
  alFoto?: (ruta: string, png: Uint8Array) => Promise<void>;
}

const ID_CSS = "sfh-embed-css";
const MARGEN = 8;
const ESPERA_LECTURA_MS = 3000;
const REENVIADOS = ["pointerdown", "pointermove", "pointerup", "pointercancel", "wheel", "contextmenu"] as const;
const CSS = `
.sfh-embed{position:absolute;left:0;top:0;transform-origin:0 0;overflow:hidden;pointer-events:none;box-sizing:border-box;
  background:linear-gradient(to bottom,var(--sf-bisel-top) 0,var(--sf-bisel-mid) min(55%,90px),var(--sf-bisel-bot) 100%);
  box-shadow:inset 0 1.5px 0 var(--sf-bisel-filo)}
.sfh-embed::after{content:"";position:absolute;inset:0;pointer-events:none;box-shadow:inset 0 0 0 1px var(--sf-bisel-borde)}
.sfh-embed[hidden]{display:none}
.sfh-embed .sfh-titulo,.sfh-embed .sfh-ayuda{position:absolute;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.sfh-embed .sfh-titulo{left:18px;top:13px;height:24px;line-height:24px;color:#fff}
.sfh-embed .sfh-ayuda{top:15px;width:330px;height:20px;line-height:20px;color:rgb(173,173,173)}
.sfh-embed .sfh-modo{position:absolute;top:9px;width:175px;height:30px;min-height:var(--objetivo-min,30px);pointer-events:auto;cursor:default;
  isolation:isolate;padding:0 0 2px;margin:0;border:0;background:transparent;font:400 13px system-ui,"Segoe UI",sans-serif;color:#000}
.sfh-embed .sfh-modo::before{content:"";position:absolute;z-index:-1;left:5px;right:6px;top:3px;height:22px;border-radius:6px;
  background:#fff;box-shadow:0 0 0 0.5px rgba(0,0,0,0.12),0 1px 1px rgba(0,0,0,0.18)}
.sfh-embed[data-tema="oscuro"] .sfh-modo{color:rgba(255,255,255,0.88)}
.sfh-embed[data-tema="oscuro"] .sfh-modo::before{background:rgba(255,255,255,0.25);box-shadow:inset 0 0.5px 0 rgba(255,255,255,0.08),0 1px 1px rgba(0,0,0,0.15)}
.sfh-embed .sfh-web{position:absolute;left:1px;top:${CABECERA}px;border:0;background:rgb(14,14,14);pointer-events:none}
.sfh-embed[data-interactivo="1"] .sfh-web{pointer-events:auto}
.sfh-embed .sfh-borde{position:absolute;pointer-events:none}
.sfh-embed[data-interactivo="1"] .sfh-borde{pointer-events:auto}
.sfh-embed .sfh-borde-izq{left:0;top:${CABECERA}px;bottom:0;width:${MARGEN}px}
.sfh-embed .sfh-borde-der{right:0;top:${CABECERA}px;bottom:0;width:${MARGEN}px}
.sfh-embed .sfh-borde-abajo{left:0;right:0;bottom:0;height:${MARGEN}px}
`;

function instalarCss(): void {
  if (document.getElementById(ID_CSS)) return;
  const s = document.createElement("style");
  s.id = ID_CSS;
  s.textContent = CSS;
  document.head.appendChild(s);
}

export class VistaEmbed {
  readonly raiz = document.createElement("div");
  readonly web = document.createElement("iframe");
  private readonly titulo = document.createElement("div");
  private readonly ayuda = document.createElement("div");
  private readonly modo = document.createElement("button");
  elementoID: string | null = null;
  ruta: string | null = null;
  interactivo = false;
  estado: EstadoHtml = "cerrado";
  doc: DocResuelto | null = null;
  url: string | null = null;
  cargaMS: number | null = null;
  errorCarga: string | null = null;
  fotografiada: string | null = null;
  private generacion = 0;
  private inicio = 0;
  private sacandoFoto = false;
  private leyendo = false;
  private lecturas = 0;
  private lectura: { id: number; fin: (vista?: unknown, error?: string) => void } | null = null;
  private ultimaLectura: unknown = {};
  private ultimo = { x: NaN, y: NaN, escala: NaN, alto: NaN };

  constructor(private readonly puertas: PuertasVista) {
    instalarCss();
    this.raiz.className = "sfh-embed";
    this.raiz.hidden = true;
    this.raiz.dataset.testid = "html-embebido";
    this.raiz.setAttribute("aria-label", "HTML dentro del lienzo");
    this.titulo.className = "sfh-titulo";
    this.titulo.style.font = fuenteCss("montserrat", 700, 18, false);
    this.ayuda.className = "sfh-ayuda";
    this.ayuda.style.font = fuenteCss("montserrat", 500, 13, false);
    this.ayuda.textContent = "Doble clic para interactuar";
    this.modo.className = "sfh-modo";
    this.modo.type = "button";
    this.modo.textContent = "Editar mapa";
    this.modo.dataset.testid = "html-embebido-modo";
    this.modo.addEventListener("pointerdown", (ev) => ev.stopPropagation());
    this.modo.addEventListener("click", () => this.alternarModo());
    this.web.className = "sfh-web";
    this.web.title = "Documento HTML interactivo";
    this.web.setAttribute("sandbox", "allow-scripts allow-forms");
    this.web.setAttribute("allow", "");
    this.web.referrerPolicy = "no-referrer";
    const bordes = ["izq", "der", "abajo"].map((lado) => {
      const b = document.createElement("div");
      b.className = `sfh-borde sfh-borde-${lado}`;
      b.dataset.testid = `html-embebido-borde-${lado}`;
      for (const t of REENVIADOS) b.addEventListener(t, (ev) => this.reenviar(ev), { passive: false });
      return b;
    });
    this.raiz.append(this.web, ...bordes, this.titulo, this.ayuda, this.modo);
  }

  get visible(): boolean { return !this.raiz.hidden; }

  private reenviar(ev: Event): void {
    const destino = this.puertas.destino;
    if (!destino) return;
    ev.preventDefault();
    ev.stopPropagation();
    const Tipo = ev.constructor as new (tipo: string, init: Event) => Event;
    destino.dispatchEvent(new Tipo(ev.type, ev));
  }

  colocar(e: Elemento, m: Rect, desfase: Punto, enVista: boolean): void {
    const ruta = rutaEmbed(e);
    if (ruta === undefined) { this.raiz.hidden = true; return; }
    const id = el.id(e);
    const cambio = this.elementoID !== id || this.ruta !== ruta;
    this.elementoID = id;
    this.ruta = ruta;
    const alto = altoLogico(e);
    const escala = m.width / ANCHO_LOGICO;
    const x = desfase.x + m.x, y = desfase.y + m.y;
    const u = this.ultimo;
    if (u.escala !== escala || u.alto !== alto) {
      Object.assign(this.raiz.style, { width: `${ANCHO_LOGICO}px`, height: `${alto}px` });
      Object.assign(this.web.style, { width: `${ANCHO_LOGICO - 2}px`, height: `${Math.max(0, alto - CABECERA - 1)}px` });
      this.titulo.style.width = `${ANCHO_LOGICO - 580}px`;
      this.ayuda.style.left = `${ANCHO_LOGICO - 550}px`;
      this.modo.style.left = `${ANCHO_LOGICO - 195}px`;
    }
    const movido = u.x !== x || u.y !== y || u.escala !== escala;
    if (movido) this.raiz.style.transform = `translate(${x}px,${y}px) scale(${escala})`;
    this.ultimo = { x, y, escala, alto };
    const antes = this.raiz.hidden;
    this.raiz.hidden = !enVista;
    if (cambio) {
      this.ponerModoTrabajo(true);
      this.fotografiada = null;
      this.titulo.textContent = typeof e.name === "string" ? e.name : "HTML interactivo";
      void this.cargar(ruta);
    } else {
      if (antes !== this.raiz.hidden) this.alCambiar();
      if (movido || antes !== this.raiz.hidden) this.fotografiar();
    }
  }

  private alCambiar(): void { this.puertas.alCambiar(); }

  private async cargar(ruta: string): Promise<void> {
    const gen = ++this.generacion;
    this.estado = "cargando";
    this.doc = null;
    this.url = null;
    this.cargaMS = null;
    this.errorCarga = null;
    this.ultimaLectura = {};
    this.inicio = performance.now();
    this.alCambiar();
    try {
      const doc = await this.puertas.abrir(ruta);
      if (gen !== this.generacion) return;
      this.doc = doc;
      this.url = doc.url;
      this.web.src = doc.url ?? "about:blank";
    } catch {
      if (gen !== this.generacion) return;
      this.estado = "error";
      this.web.removeAttribute("src");
      this.ayuda.textContent = "No se encontró el HTML local";
      this.alCambiar();
    }
  }

  ocultar(): void {
    this.raiz.hidden = true;
    this.desactivar();
    this.alCambiar();
  }

  activar(): void {
    if (this.raiz.hidden) return;
    this.ponerModoTrabajo(true);
    this.web.focus();
  }

  desactivar(): void { this.ponerModoTrabajo(false); }

  ponerModoTrabajo(activo: boolean): void {
    this.interactivo = activo;
    this.raiz.dataset.interactivo = activo ? "1" : "0";
    this.modo.textContent = activo ? "Editar mapa" : "Trabajar";
    this.ayuda.textContent = activo ? "Trabajar · clic directo" : "Editar · mueve el objeto";
  }

  private alternarModo(): void {
    this.ponerModoTrabajo(!this.interactivo);
    if (!this.interactivo) this.puertas.alSalirModo();
  }

  escapar(alSalir: () => void): void {
    const w = this.web.contentWindow;
    if (this.estado !== "listo" || !w) { this.desactivar(); alSalir(); return; }
    w.postMessage({ sfmapHtml: "escapar" }, "*");
  }

  recibir(m: MensajeHtml, alSalir: () => void): void {
    if (m.tipo === "titulo") { this.titulo.textContent = m.titulo ?? ""; this.fotografiar(); }
    else if (m.tipo === "listo") {
      this.estado = "listo";
      this.cargaMS = performance.now() - this.inicio;
      if (typeof m.url === "string") this.url = m.url;
      this.alCambiar();
      requestAnimationFrame(() => requestAnimationFrame(() => this.fotografiar()));
    } else if (m.tipo === "url") { if (typeof m.url === "string") this.url = m.url; }
    else if (m.tipo === "lectura") { if (this.lectura && m.id === this.lectura.id) this.lectura.fin(m.vista, m.error); }
    else if (m.tipo === "escapar") { this.desactivar(); alSalir(); }
  }

  leerEstado(completado: (r: LecturaHtml) => void): void {
    if (this.leyendo) return;
    const base: LecturaHtml = { estado: this.estado, archivo: this.doc?.archivo ?? "", sha256: this.doc?.sha256 ?? "", url: this.url ?? "" };
    if (this.cargaMS !== null) base.carga_ms = Math.trunc(this.cargaMS);
    if (this.errorCarga !== null) base.error = this.errorCarga;
    const w = this.web.contentWindow;
    if (this.estado !== "listo" || !w) { completado(base); return; }
    this.leyendo = true;
    const version = this.generacion, id = ++this.lecturas;
    const reloj = setTimeout(() => this.lectura?.fin(undefined, "El HTML no respondió a la lectura"), ESPERA_LECTURA_MS);
    this.lectura = {
      id,
      fin: (vista, error) => {
        clearTimeout(reloj);
        this.lectura = null;
        this.leyendo = false;
        if (version !== this.generacion) return;
        if (typeof vista === "object" && vista !== null) this.ultimaLectura = vista;
        base.vista = this.ultimaLectura;
        if (error) base.error_lectura = error;
        completado(base);
      },
    };
    w.postMessage({ sfmapHtml: "leer", id }, "*");
  }

  private despejado(r: DOMRect): boolean {
    const destino = this.puertas.destino;
    for (let i = 0; i < 5; i++) for (let j = 0; j < 5; j++) {
      const x = r.left + 2 + (r.width - 4) * i / 4, y = r.top + 2 + (r.height - 4) * j / 4;
      const bajo = document.elementFromPoint(x, y);
      if (!bajo || !(bajo === destino || this.raiz.contains(bajo))) return false;
    }
    return true;
  }

  fotografiar(): void {
    const { capturar, alFoto } = this.puertas;
    const ruta = this.ruta, doc = this.doc;
    if (!capturar || !alFoto || this.sacandoFoto || !ruta || !doc || this.estado !== "listo" || this.raiz.hidden) return;
    const hash = doc.sha256 ?? "";
    if (this.fotografiada === hash) return;
    const r = this.web.getBoundingClientRect();
    if (r.width <= 0 || r.height <= 0 || !this.despejado(r)) return;
    this.sacandoFoto = true;
    void capturar({ x: r.left, y: r.top, ancho: r.width, alto: r.height, escala: ANCHO_LOGICO / r.width })
      .then((png) => {
        if (this.ruta !== ruta || png.byteLength === 0) return;
        this.fotografiada = hash;
        return alFoto(ruta, png);
      })
      .catch(() => undefined)
      .finally(() => { this.sacandoFoto = false; });
  }

  ponerTema(nombre: string): void { this.raiz.dataset.tema = nombre; }
}
