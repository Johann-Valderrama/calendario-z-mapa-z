import { aplicarVariables, instalarCromo, svgIcono } from "../barra-contextual";
import { ALTO_BANDA, lateralDe, type Lateral } from "../lateral";
import type { Lienzo, SesionPagina } from "../lienzo";
import { NOMBRE_APP } from "../marca";
import { temaDe } from "../tema";


const CSS = `
.sfh-capa{position:absolute;left:0;right:0;top:0;height:${ALTO_BANDA}px;pointer-events:none;z-index:42;font-family:var(--sf-fuente);color:var(--sf-texto);-webkit-font-smoothing:antialiased}
.sfh-capa,.sfh-capa *{box-sizing:border-box}
.sfh-banda{position:absolute;inset:0;pointer-events:auto;user-select:none;-webkit-user-select:none;
  background:linear-gradient(to bottom,var(--sf-bisel-top) 0,var(--sf-bisel-mid) min(55%,90px),var(--sf-bisel-bot) 100%);box-shadow:inset 0 1px 0 var(--sf-bisel-filo)}
.sfh-filo{position:absolute;left:var(--sf-lateral-ancho,0px);right:0;bottom:0;height:1px;background:var(--sf-bisel-borde);pointer-events:none}
.sfh-contenido{position:absolute;left:14px;top:0;bottom:0;max-width:calc(100% - 120px);display:flex;align-items:center;gap:8px;min-width:0;cursor:default}
.sfh-toggle{width:30px;height:30px;min-width:30px;border-radius:8px;flex:none}
.sfh-ruta{flex:0 1000 auto;min-width:0;overflow:hidden;white-space:nowrap;text-overflow:ellipsis;font:500 13px/18px var(--sf-fuente);color:var(--sf-pie)}
.sfh-sep{flex:none;font:400 13px/18px var(--sf-fuente);color:var(--sf-pie);opacity:.5}
.sfh-nombre{flex:0 1 auto;min-width:0;overflow:hidden;white-space:nowrap;text-overflow:ellipsis;font:700 13.5px/20px var(--sf-fuente);color:var(--sfh-titulo)}
`;

function instalarCss(): void {
  if (document.getElementById("sfh-css")) return;
  const s = document.createElement("style");
  s.id = "sfh-css";
  s.textContent = CSS;
  document.head.appendChild(s);
}

const el = <K extends keyof HTMLElementTagNameMap>(tag: K, attrs: Record<string, string> = {}, ...hijos: (Node | string)[]): HTMLElementTagNameMap[K] => {
  const n = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) n.setAttribute(k, v);
  n.append(...hijos);
  return n;
};

export class Header {
  readonly raiz: HTMLElement;
  private toggle: HTMLButtonElement;
  private ruta: HTMLElement;
  private sep: HTMLElement;
  private nombre: HTMLElement;
  private lateral: Lateral | undefined;
  private quitar: (() => void)[] = [];
  private temaVisto: unknown;

  constructor(private lienzo: Lienzo, private sesion: SesionPagina) {
    instalarCromo();
    instalarCss();
    this.lateral = lateralDe(lienzo);
    this.toggle = el("button", { type: "button", class: "sf-boton sfh-toggle", "aria-label": "Mostrar u ocultar los espacios", "data-testid": "header-toggle" });
    this.toggle.innerHTML = svgIcono("panel", 20);
    this.ruta = el("span", { class: "sfh-ruta", "data-testid": "header-ruta" });
    this.sep = el("span", { class: "sfh-sep", "aria-hidden": "true" }, "/");
    this.nombre = el("span", { class: "sfh-nombre", "data-testid": "header-nombre" }, NOMBRE_APP);
    const contenido = el("div", { class: "sfh-contenido", "data-testid": "header-contenido" }, this.toggle, this.ruta, this.sep, this.nombre);
    contenido.addEventListener("click", (ev) => { if (ev.detail < 2) this.lateral?.alternar(); });
    const banda = el("div", { class: "sfh-banda", "data-testid": "header-banda" }, contenido);
    this.raiz = el("header", { class: "sfh-capa", "data-testid": "header" }, banda, el("div", { class: "sfh-filo" }));
    banda.addEventListener("contextmenu", (ev) => ev.preventDefault());
    lienzo.contenedor.append(this.raiz);
    this.temaVisto = lienzo.tema;
    this.aplicarTema();
    this.quitar.push(
      lienzo.on("pagina", () => this.repintar()),
      lienzo.on("cuadro", () => {
        if (lienzo.tema === this.temaVisto) return;
        this.temaVisto = lienzo.tema;
        this.aplicarTema();
      }),
    );
    if (this.lateral) this.quitar.push(this.lateral.alCambiar(() => this.repintar()));
    this.repintar();
  }

  destruir(): void {
    for (const q of this.quitar) q();
    this.raiz.remove();
  }

  private aplicarTema(): void {
    const t = temaDe(this.lienzo.tema);
    aplicarVariables(this.raiz, t);
    this.raiz.style.setProperty("--sfh-titulo", t.tituloTexto);
  }

  private repintar(): void {
    const id = this.sesion.id;
    const nombre = this.lateral?.nombreDePagina(id) ?? this.sesion.nombre;
    const ruta = this.lateral?.rutaDePagina(id) ?? "";
    this.nombre.textContent = nombre || NOMBRE_APP;
    this.nombre.title = nombre || "";
    this.ruta.textContent = ruta;
    this.ruta.title = ruta;
    this.ruta.hidden = this.sep.hidden = !ruta;
    const abierto = this.lateral?.abierto ?? false;
    this.toggle.setAttribute("aria-expanded", String(abierto));
    this.toggle.classList.toggle("sf-activo", abierto);
  }
}
