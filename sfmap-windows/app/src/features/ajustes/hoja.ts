import { aplicarVariables } from "../barra-contextual";
import type { Lienzo } from "../lienzo";
import { temaDe } from "../tema";
import { gruposDeAtajos, type GrupoAtajos } from "./filas";
import { el } from "./estilos";

export class HojaAtajos {
  private raiz: HTMLElement | null = null;
  private quitarTema: (() => void) | null = null;
  constructor(private lienzo: Lienzo) {}

  get abierta(): boolean { return this.raiz !== null; }
  alternar(): void { if (this.raiz) this.cerrar(); else this.abrir(); }

  abrir(): void {
    if (this.raiz) return;
    const grupos = gruposDeAtajos(this.lienzo.herramientas);
    const columnas = [el("div", { class: "sfa-hoja-col" }), el("div", { class: "sfa-hoja-col" })];
    const alto = [0, 0];
    grupos.forEach((g, i) => { const c = alto[0] <= alto[1] ? 0 : 1; alto[c] += g.filas.length + 1; columnas[c].append(this.grupo(g, i)); });
    const cerrar = el("button", { type: "button", class: "sf-boton sf-boton--texto", "data-testid": "hoja-atajos-cerrar", "aria-label": "Cerrar la hoja de atajos" }, "Cerrar");
    const tarjeta = el("div", { class: "sf-tarjeta sfa-hoja-tarjeta", role: "dialog", "aria-modal": "true", "aria-label": "Atajos de teclado", "data-testid": "hoja-atajos-tarjeta" },
      el("div", { class: "sfa-hoja-cab" }, el("span", { class: "sfa-hoja-titulo" }, "Atajos"), cerrar),
      el("div", { class: "sfa-hoja-cuerpo" }, ...columnas),
      el("p", { class: "sfa-hoja-nota", "data-testid": "hoja-nota-modos" },
        "En el modo clase (F5) y en el modo recorte siguen valiendo los atajos del menú; las demás teclas no actúan."));
    const raiz = el("div", { class: "sfa-hoja", "data-testid": "hoja-atajos" }, tarjeta);
    cerrar.addEventListener("click", () => this.cerrar());
    raiz.addEventListener("pointerdown", (ev) => { if (ev.target === raiz) this.cerrar(); });
    raiz.addEventListener("contextmenu", (ev) => ev.preventDefault());
    this.aplicarTema(raiz);
    this.lienzo.contenedor.append(raiz);
    this.raiz = raiz;
    let visto = this.lienzo.tema;
    this.quitarTema = this.lienzo.on("cuadro", () => {
      if (this.lienzo.tema === visto) return;
      visto = this.lienzo.tema;
      this.aplicarTema(raiz);
    });
    cerrar.focus({ preventScroll: true });
  }

  cerrar(): void {
    if (!this.raiz) return;
    this.quitarTema?.();
    this.quitarTema = null;
    this.raiz.remove();
    this.raiz = null;
    this.lienzo.canvas.focus({ preventScroll: true });
  }

  private grupo(g: GrupoAtajos, i: number): HTMLElement {
    const n = el("section", { class: "sfa-grupo", "data-testid": `hoja-grupo-${i}` }, el("h3", {}, g.titulo));
    for (const f of g.filas) {
      const texto = el("span", {}, f.texto);
      if (f.propia) texto.append(el("em", { class: "sfa-propia", "data-testid": "hoja-propia" }, "de esta versión"));
      n.append(el("div", { class: "sfa-fila-atajo" }, el("b", {}, f.tecla), texto));
    }
    return n;
  }

  private aplicarTema(raiz: HTMLElement): void {
    const t = temaDe(this.lienzo.tema);
    aplicarVariables(raiz, t);
    raiz.style.setProperty("--sfa-titulo", t.tituloTexto);
  }
}
