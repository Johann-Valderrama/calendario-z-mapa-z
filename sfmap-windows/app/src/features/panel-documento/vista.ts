import { aplicarVariables, iconoBisel } from "../barra-contextual";
import type { Tema } from "../tema";
import { instalarEstilos } from "./estilos";

const el = <K extends keyof HTMLElementTagNameMap>(tag: K, clase: string, testid?: string): HTMLElementTagNameMap[K] => {
  const n = document.createElement(tag);
  n.className = clase;
  if (testid) n.dataset.testid = testid;
  return n;
};

export interface EventosVista {
  alCerrar(): void;
  alRecargar(): void;
  alLiga(liga: string): void;
  alArrastrar(xVentana: number): void;
}

export class VistaPanel {
  readonly capa = el("div", "sfd-capa", "panel-documento");
  readonly banda = el("div", "sfd-banda", "panel-documento-banda");
  readonly panel = el("div", "sfd-panel");
  readonly titulo = el("div", "sfd-titulo", "panel-documento-titulo");
  readonly ruta = el("div", "sfd-ruta", "panel-documento-ruta");
  readonly cuerpo = el("div", "sfd-cuerpo", "panel-documento-cuerpo");
  readonly web = el("div", "sfd-web", "panel-documento-web");
  readonly marco = document.createElement("iframe");
  private readonly cerrar = el("button", "sfd-cerrar", "panel-documento-cerrar");
  private readonly recargar = el("button", "sfd-recargar", "panel-documento-recargar");
  private readonly agarre = el("div", "sfd-agarre", "panel-documento-agarre");
  private tema: Tema | null = null;
  private quitar: (() => void)[] = [];

  constructor(contenedor: HTMLElement, private ev: EventosVista) {
    instalarEstilos();
    this.capa.hidden = true;
    this.cerrar.type = "button";
    this.cerrar.setAttribute("aria-label", "Cerrar el documento");
    this.cerrar.addEventListener("click", () => ev.alCerrar());
    this.recargar.type = "button";
    this.recargar.textContent = "Recargar";
    this.recargar.hidden = true;
    this.recargar.addEventListener("click", () => ev.alRecargar());
    this.marco.setAttribute("sandbox", "allow-scripts allow-forms");
    this.marco.setAttribute("allow", "");
    this.marco.referrerPolicy = "no-referrer";
    this.marco.title = "Documento HTML";
    this.web.hidden = true;
    this.web.append(this.marco);
    this.cuerpo.addEventListener("click", (e) => {
      const liga = (e.target as Element).closest<HTMLElement>("[data-liga]")?.dataset.liga;
      if (liga !== undefined) ev.alLiga(liga);
    });
    this.cuerpo.addEventListener("keydown", (e) => {
      if (e.key !== "Enter") return;
      const liga = (e.target as Element).closest<HTMLElement>("[data-liga]")?.dataset.liga;
      if (liga !== undefined) ev.alLiga(liga);
    });
    this.cablearAgarre();
    const filo = el("div", "sfd-filo");
    const linea = el("div", "sfd-linea");
    this.panel.append(this.cuerpo, this.web, filo, linea, this.titulo, this.ruta, this.recargar, this.cerrar, this.agarre);
    this.capa.append(this.banda, this.panel);
    contenedor.append(this.capa);
  }

  private cablearAgarre(): void {
    let id: number | null = null;
    const mover = (e: PointerEvent) => { if (e.pointerId === id) this.ev.alArrastrar(e.clientX); };
    const soltar = (e: PointerEvent) => {
      if (e.pointerId !== id) return;
      id = null;
      this.agarre.dataset.arrastrando = "0";
      window.removeEventListener("pointermove", mover, true);
      window.removeEventListener("pointerup", soltar, true);
      window.removeEventListener("pointercancel", soltar, true);
    };
    this.agarre.addEventListener("pointerdown", (e) => {
      if (e.button !== 0 || id !== null) return;
      e.preventDefault();
      id = e.pointerId;
      this.agarre.dataset.arrastrando = "1";
      try { this.agarre.setPointerCapture(e.pointerId); } catch { }
      window.addEventListener("pointermove", mover, true);
      window.addEventListener("pointerup", soltar, true);
      window.addEventListener("pointercancel", soltar, true);
    });
    this.quitar.push(() => { id = null; });
  }

  ponerAncho(px: number): void { this.capa.style.setProperty("--sfd-ancho", `${px}px`); }
  mostrar(si: boolean): void { this.capa.hidden = !si; }
  get visible(): boolean { return !this.capa.hidden; }

  ponerTema(t: Tema): void {
    this.tema = t;
    aplicarVariables(this.capa, t);
    this.capa.style.setProperty("--sfd-titulo", t.tituloTexto);
    this.capa.style.setProperty("--sfd-reticula", t.reticula);
    this.cerrar.replaceChildren(iconoBisel("equis", t, undefined, 20));
  }

  ponerCabecera(titulo: string, ruta: string): void {
    this.titulo.textContent = titulo;
    this.titulo.title = titulo;
    const dentro = document.createElement("span");
    dentro.textContent = ruta;
    this.ruta.replaceChildren(dentro);
    this.ruta.title = ruta;
  }

  modoHtml(si: boolean): void {
    this.cuerpo.hidden = si;
    this.web.hidden = !si;
    this.recargar.hidden = !si;
    this.capa.style.setProperty("--sfd-controles", si ? "110px" : "38px");
  }

  ponerContenido(nodo: Node, restaurarScroll = false): void {
    const y = this.cuerpo.scrollTop;
    this.cuerpo.replaceChildren(nodo);
    this.cuerpo.scrollTop = restaurarScroll ? y : 0;
  }

  get anchoCuerpo(): number { return Math.max(240, this.cuerpo.clientWidth - 24); }
  get temaActual(): Tema | null { return this.tema; }

  destruir(): void {
    for (const q of this.quitar) q();
    this.capa.remove();
  }
}
