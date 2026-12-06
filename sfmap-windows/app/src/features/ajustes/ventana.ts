import { teclasPara } from "../plataforma";
import { aplicarVariables, svgIcono } from "../barra-contextual";
import type { Lienzo, SesionPagina } from "../lienzo";
import { guardarActivos, leerActivos, panelDocumentoDe } from "../panel-documento";
import { portatilDe } from "../portatil";
import { temaDe } from "../tema";
import { el } from "./estilos";
import { FONDOS, MODOS_TEMA, PIE, SUBTITULO, TITULO } from "./reglas";
import type { Ajustes } from "./servicio";

export class VentanaAjustes {
  readonly raiz: HTMLElement;
  private boton: HTMLButtonElement;
  private pop: HTMLElement | null = null;
  private quitar: (() => void)[] = [];
  private temaVisto: unknown;

  constructor(private lienzo: Lienzo, private sesion: SesionPagina, private ajustes: Ajustes, private alAtajos: () => void) {
    this.boton = el("button", { type: "button", class: "sf-boton sfa-engrane", "aria-label": "Ajustes", title: teclasPara("Ajustes  Ctrl+,"), "aria-haspopup": "dialog",
      "aria-expanded": "false", "data-testid": "ajustes-engrane" });
    this.boton.innerHTML = svgIcono("engrane", 20);
    this.boton.addEventListener("click", () => this.alternar());
    this.raiz = el("div", { class: "sfa-capa", "data-testid": "ajustes-capa" }, this.boton);
    lienzo.contenedor.append(this.raiz);
    this.temaVisto = lienzo.tema;
    this.aplicarTema();
    this.quitar.push(
      lienzo.on("cuadro", () => {
        if (lienzo.tema === this.temaVisto) return;
        this.temaVisto = lienzo.tema;
        this.aplicarTema();
        this.redibujarSiAbierta();
      }),
      ajustes.alCambiar(() => this.redibujarSiAbierta()),
    );
    const fuera = (ev: PointerEvent) => {
      if (!this.pop) return;
      const n = ev.target as Node;
      if (!this.pop.contains(n) && !this.boton.contains(n)) this.cerrar();
    };
    document.addEventListener("pointerdown", fuera, true);
    this.quitar.push(() => document.removeEventListener("pointerdown", fuera, true));
  }

  destruir(): void {
    for (const q of this.quitar) q();
    this.raiz.remove();
  }

  get abierta(): boolean { return this.pop !== null; }
  alternar(): void { if (this.pop) this.cerrar(); else this.abrir(); }

  abrir(): void {
    if (this.pop) return;
    this.pop = el("div", { class: "sf-tarjeta sfa-pop", role: "dialog", "aria-label": TITULO, "data-testid": "ajustes" });
    this.raiz.append(this.pop);
    this.boton.setAttribute("aria-expanded", "true");
    this.boton.classList.add("sf-activo");
    this.pintar();
  }

  cerrar(): void {
    if (!this.pop) return;
    this.pop.remove();
    this.pop = null;
    this.boton.setAttribute("aria-expanded", "false");
    this.boton.classList.remove("sf-activo");
  }

  private redibujarSiAbierta(): void { if (this.pop) this.pintar(); }

  private aplicarTema(): void {
    const t = temaDe(this.lienzo.tema);
    aplicarVariables(this.raiz, t);
    this.raiz.style.setProperty("--sfa-titulo", t.tituloTexto);
  }

  private pintar(): void {
    const pop = this.pop;
    if (!pop) return;
    const foco = document.activeElement instanceof HTMLElement && pop.contains(document.activeElement) ? document.activeElement.dataset.testid : null;
    const hayPagina = !!this.sesion.id;
    const accion = (id: string, texto: string, activa: boolean, alPulsar: () => void) => {
      const b = el("button", { type: "button", class: "sfa-accion", "data-testid": `ajustes-${id}` }, texto);
      b.disabled = !activa;
      b.addEventListener("click", () => { this.cerrar(); alPulsar(); });
      return b;
    };
    const segmentado = <T extends string>(nombre: string, id: string, opciones: readonly { id: T; nombre: string }[], actual: T, poner: (v: T) => void) => {
      const g = el("div", { class: "sfa-seg", role: "radiogroup", "aria-label": nombre, "data-testid": `ajustes-${id}` });
      for (const o of opciones) {
        const b = el("button", { type: "button", role: "radio", "aria-checked": String(o.id === actual), "data-testid": `ajustes-${id}-${o.id}` }, o.nombre);
        b.addEventListener("click", () => poner(o.id));
        g.append(b);
      }
      return el("div", { class: "sfa-fila" }, el("span", {}, nombre), g);
    };
    const mapa = el("input", { type: "checkbox", "data-testid": "ajustes-minimapa" });
    mapa.checked = this.ajustes.minimapa;
    mapa.addEventListener("change", () => this.ajustes.ponerMinimapa(mapa.checked));
    const documentos = el("input", { type: "checkbox", "data-testid": "ajustes-documentos" });
    documentos.checked = panelDocumentoDe(this.lienzo)?.activos ?? leerActivos();
    documentos.addEventListener("change", () => {
      const panel = panelDocumentoDe(this.lienzo);
      if (panel) panel.ponerActivos(documentos.checked);
      else guardarActivos(documentos.checked);
    });
    const portatil = portatilDe(this.lienzo);
    pop.replaceChildren(
      el("div", { class: "sfa-titulo" }, TITULO),
      el("div", { class: "sfa-sub", "data-testid": "ajustes-subtitulo" }, SUBTITULO),
      el("div", { class: "sfa-seccion" }, "ARCHIVOS"),
      accion("plantilla", "Descargar plantilla…", hayPagina, () => { void portatil?.descargar(true); }),
      accion("lienzo", "Descargar lienzo…", hayPagina, () => { void portatil?.descargar(false); }),
      accion("importar", "Importar .sfmap…", true, () => { void portatil?.importar(); }),
      el("div", { class: "sfa-seccion" }, "LECTURA"),
      el("label", { class: "sfa-casilla" }, mapa, "Mostrar minimapa"),
      el("label", { class: "sfa-casilla" }, documentos, "Abrir documentos al pulsar"),
      segmentado("Tema", "tema", MODOS_TEMA, this.ajustes.modoTema, (m) => this.ajustes.ponerTema(m)),
      segmentado("Fondo", "fondo", FONDOS, this.ajustes.fondo, (f) => this.ajustes.ponerFondo(f)),
      accion("atajos", "Atajos de teclado", true, this.alAtajos),
      el("div", { class: "sfa-pie" }, teclasPara(PIE)),
    );
    if (foco) pop.querySelector<HTMLElement>(`[data-testid="${foco}"]`)?.focus({ preventScroll: true });
  }
}
