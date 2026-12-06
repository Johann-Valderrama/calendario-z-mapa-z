import { aplicarVariables, instalarCromo, svgIcono } from "../barra-contextual";
import type { Lienzo } from "../lienzo";
import { temaDe, type Tema } from "../tema";
import { GRUPOS, defDe, textoGlobo, type DefHerramienta } from "./catalogo";
import { GloboRail, h, svgNodo } from "./dom";
import { crearPanelGoma } from "./panel-goma";
import { crearPanelTinta } from "./panel-tinta";


const LADO = 48, HUECO = 4;
const ZONA_VARIANTES = 18;

const CSS = `
.sf-rail{left:12px;top:60px;width:58px;padding:8px 5px 4px;display:flex;flex-direction:column;gap:${HUECO}px}
.sf-rail .sf-boton{width:${LADO}px;height:${LADO}px;margin:0;border-radius:11px}
.sf-rail .sf-boton+.sf-boton{margin-top:0}
.sf-rail .sf-boton.sf-activo{border-radius:7px}
.sf-rail .sf-boton.sf-activo::before{content:"";position:absolute;left:0;top:6px;bottom:6px;width:3px;border-radius:2px;background:var(--sf-acento)}
.sf-rail .sfr-grupo{position:relative;margin-top:5px}
.sf-rail .sfr-grupo:first-child{margin-top:0}
.sf-rail .sfr-grupo:not(:first-child)::before{content:"";position:absolute;left:6px;right:6px;top:-5px;height:2px;
  border-top:1px solid var(--sf-bisel-borde);border-bottom:1px solid var(--sf-filo-surco);pointer-events:none}
.sfr-desplegable{padding:5px;border-radius:12px;display:flex;flex-direction:column;gap:6px}
.sfr-rejilla{display:grid;gap:3px}
.sfr-desplegable .sf-boton{width:38px;height:38px;border-radius:9px}
.sfr-panel{display:flex;flex-direction:column;gap:6px;padding:4px 6px 6px;font:500 11px/1.2 var(--sf-fuente);color:var(--sf-texto);width:216px}
.sfr-rot{font:700 9px/12px var(--sf-fuente);letter-spacing:.5px;color:var(--sf-pie);display:flex;align-items:center;justify-content:space-between}
.sfr-fila{display:flex;flex-wrap:wrap;gap:6px;align-items:center}
.sfr-casilla{appearance:none;width:24px;height:24px;padding:0;margin:0;border-radius:7px;border:1px solid var(--sf-trazo);background:var(--sf-card-relleno);
  color:var(--sf-texto);display:inline-flex;align-items:center;justify-content:center;outline:none;cursor:default;flex:none}
.sfr-redonda{border-radius:12px}
.sfr-casilla[aria-pressed="true"]{border-color:var(--sf-acento);box-shadow:inset 0 0 0 1.5px var(--sf-acento)}
.sfr-casilla:focus-visible,.sfr-opcion:focus-visible{box-shadow:0 0 0 2px var(--sf-acento)}
.sfr-disco{display:block;border-radius:50%;background:var(--sf-acento);flex:none}
.sfr-opcion{appearance:none;height:24px;padding:0 12px;border-radius:7px;border:1px solid var(--sf-trazo);background:var(--sf-lienzo);color:var(--sf-texto);
  font:600 11px/1 var(--sf-fuente);outline:none;cursor:default}
.sfr-opcion[aria-pressed="true"]{border-color:var(--sf-acento);color:var(--sf-acento)}
.sfr-opcion:disabled{opacity:.4}
.sf-raiz.sfr-capa{z-index:31}
.sfr-panel.sfr-tinta{display:block;box-sizing:content-box;width:216px;padding:6px 10px;gap:0}
.sfr-lap{position:relative;width:216px;overflow:hidden}
.sfr-lap>*,.sfr-esp>*,.sfr-rec>*{position:absolute}
.sfr-muestra,.sfr-espectro{display:block}
.sfr-esp{width:216px;touch-action:none}
.sfr-rec{width:216px;height:20px}
.sfr-cel{appearance:none;margin:0;padding:0;width:20px;height:20px;min-width:var(--objetivo-min,20px);min-height:var(--objetivo-min,20px);
  border-radius:6px;border:1px solid var(--sf-trazo);outline:none;cursor:default}
.sfr-cel>svg{position:absolute;left:-1px;top:-1px}
.sfr-cel[aria-pressed="true"]::after{content:"";position:absolute;inset:-5px;border:2px solid var(--sf-acento);border-radius:9px;pointer-events:none}
.sfr-gr{appearance:none;margin:0;padding:0;height:30px;min-width:var(--objetivo-min,24px);min-height:var(--objetivo-min,30px);border:0;background:transparent;
  display:flex;align-items:center;justify-content:center;outline:none;cursor:default}
.sfr-gr .sfr-disco{position:relative;background:currentColor}
.sfr-gr[aria-pressed="true"]{color:#fff!important}
.sfr-gr[aria-pressed="true"]::before{content:"";position:absolute;inset:1px 1.5px;border-radius:8px;background:var(--sf-acento)}
.sfr-cel:focus-visible,.sfr-gr:focus-visible,.sfr-gotero:focus-visible{box-shadow:0 0 0 2px var(--sf-acento)}
.sfr-gotero{appearance:none;margin:0;padding:0;width:24px;height:18px;min-width:var(--objetivo-min,24px);min-height:var(--objetivo-min,18px);border-radius:6px;
  border:1px solid var(--sf-trazo);background:var(--sf-lienzo);color:var(--sf-texto);outline:none;cursor:default}
.sfr-gotero>svg{position:absolute;left:-1px;top:-1px;display:block}
.sfr-gotero:disabled{opacity:.4}
`;

function instalarCss(): void {
  if (document.getElementById("sf-rail-css")) return;
  const s = document.createElement("style");
  s.id = "sf-rail-css";
  s.textContent = CSS;
  document.head.appendChild(s);
}

const icono = (d: DefHerramienta) => svgNodo(svgIcono(d.icono, 22));

export class Rail {
  readonly raiz: HTMLElement;
  private tarjeta: HTMLElement;
  private globo: GloboRail;
  private botones = new Map<string, HTMLButtonElement>();
  private ultimaDe = new Map<string, string>();
  private desplegable: HTMLElement | null = null;
  private abierto: string | null = null;
  private limpiarPanel: (() => void) | null = null;
  private quitar: (() => void)[] = [];
  private temaActual: unknown;

  constructor(private lienzo: Lienzo) {
    instalarCromo();
    instalarCss();
    this.raiz = h("div", { clase: "sf-raiz sfr-capa", "data-testid": "capa-rail" });
    this.tarjeta = h("div", { clase: "sf-tarjeta sf-rail", role: "toolbar", "aria-label": "Herramientas", "aria-orientation": "vertical", "data-testid": "rail" });
    this.raiz.append(this.tarjeta);
    this.globo = new GloboRail(this.raiz);
    this.raiz.addEventListener("contextmenu", (ev) => ev.preventDefault());
    this.raiz.addEventListener("wheel", (ev) => { if (ev.ctrlKey) ev.preventDefault(); }, { passive: false });

    for (const g of GRUPOS) this.montarGrupo(g.id, g.items);
    lienzo.contenedor.append(this.raiz);
    this.temaActual = lienzo.tema;
    aplicarVariables(this.raiz, this.tema);
    this.repintar();

    const cerrar = () => this.cerrarDesplegable();
    lienzo.canvas.addEventListener("pointerdown", cerrar, true);
    const esc = (ev: KeyboardEvent) => { if (ev.key === "Escape") this.cerrarDesplegable(); };
    window.addEventListener("keydown", esc, true);
    window.addEventListener("blur", cerrar);
    this.quitar.push(
      () => lienzo.canvas.removeEventListener("pointerdown", cerrar, true),
      () => window.removeEventListener("keydown", esc, true),
      () => window.removeEventListener("blur", cerrar),
      lienzo.on("herramienta", () => { this.cerrarDesplegable(); this.repintar(); }),
      lienzo.on("cuadro", () => {
        if (lienzo.tema === this.temaActual) return;
        this.temaActual = lienzo.tema;
        aplicarVariables(this.raiz, this.tema);
        this.repintar();
      }),
    );
  }

  destruir(): void {
    this.cerrarDesplegable();
    for (const q of this.quitar) q();
    this.raiz.remove();
  }

  private get tema(): Tema { return temaDe(this.lienzo.tema); }
  get grupoAbierto(): string | null { return this.abierto; }

  private itemsDe(grupo: string): readonly string[] { return GRUPOS.find((g) => g.id === grupo)?.items ?? []; }
  private activa(): string { return this.lienzo.herramienta; }
  private mostrada(grupo: string): DefHerramienta {
    const items = this.itemsDe(grupo), a = this.activa();
    return defDe(items.includes(a) ? a : this.ultimaDe.get(grupo) ?? items[0])!;
  }

  private montarGrupo(id: string, items: readonly string[]): void {
    const b = h("button", { type: "button", clase: "sf-boton", "data-testid": `rail-${id}`, "data-grupo": id, "aria-label": id }) as HTMLButtonElement;
    if (items.length > 1) b.dataset.variantes = String(items.length);
    b.addEventListener("click", (ev) => {
      const r = b.getBoundingClientRect();
      const enPunto = items.length > 1 && ev.clientX >= r.right - ZONA_VARIANTES - 1 && ev.clientY >= r.bottom - ZONA_VARIANTES - 1;
      if (enPunto) this.alternarDesplegable(id);
      else this.pulsar(id);
      this.lienzo.canvas.focus({ preventScroll: true });
    });
    b.addEventListener("contextmenu", () => { if (items.length > 1) this.alternarDesplegable(id); });
    b.addEventListener("pointerenter", () => { const d = this.mostrada(id); this.globo.mostrar(b, textoGlobo(d.nombre, items.length), d.tecla || undefined); });
    b.addEventListener("pointerleave", () => this.globo.quitar());
    b.addEventListener("pointerdown", () => this.globo.quitar());
    const celda = h("div", { clase: "sfr-grupo" }, b);
    this.tarjeta.append(celda);
    this.botones.set(id, b);
  }

  repintar(): void {
    const a = this.activa();
    for (const [id, b] of this.botones) {
      const items = this.itemsDe(id), d = this.mostrada(id), enGrupo = items.includes(a);
      b.replaceChildren(icono(d));
      b.classList.toggle("sf-activo", enGrupo);
      b.setAttribute("aria-pressed", String(enGrupo));
      b.setAttribute("aria-label", textoGlobo(d.nombre, items.length) + (d.tecla ? ` (${d.tecla})` : ""));
      b.dataset.herramienta = d.id;
      if (items.length > 1) b.setAttribute("aria-expanded", String(this.abierto === id));
    }
  }

  private pulsar(grupo: string): void {
    const items = this.itemsDe(grupo);
    if (items.includes(this.activa()) && items.length > 1) this.alternarDesplegable(grupo);
    else this.elegir(grupo, this.mostrada(grupo).id);
  }

  private alternarDesplegable(grupo: string): void {
    if (this.abierto === grupo) this.cerrarDesplegable();
    else this.abrirDesplegable(grupo);
  }

  elegir(grupo: string, id: string): void {
    this.ultimaDe.set(grupo, id);
    const reabrir = grupo === "tinta" && this.abierto === grupo;
    this.cerrarDesplegable();
    this.lienzo.ponerHerramienta(id);
    this.repintar();
    if (reabrir) this.abrirDesplegable(grupo);
  }

  abrirGrupoDe(id: string): void {
    const g = GRUPOS.find((x) => x.items.includes(id));
    if (g && g.items.length > 1 && this.abierto !== g.id) this.abrirDesplegable(g.id);
  }

  cerrarDesplegable(): void {
    this.limpiarPanel?.();
    this.limpiarPanel = null;
    this.desplegable?.remove();
    this.desplegable = null;
    if (this.abierto !== null) { const b = this.botones.get(this.abierto); b?.setAttribute("aria-expanded", "false"); }
    this.abierto = null;
  }

  private abrirDesplegable(grupo: string): void {
    this.cerrarDesplegable();
    const items = this.itemsDe(grupo), boton = this.botones.get(grupo)!;
    this.abierto = grupo;
    boton.setAttribute("aria-expanded", "true");
    const esTinta = grupo === "tinta";
    const columnas = esTinta ? items.length : items.length > 4 ? 2 : 1;
    const rejilla = h("div", { clase: "sfr-rejilla", estilo: `grid-template-columns:repeat(${columnas},38px)` });
    const a = this.activa();
    for (const id of items) {
      const d = defDe(id)!;
      const b = h("button", {
        type: "button", clase: "sf-boton" + (id === a ? " sf-activo" : ""), "data-testid": `rail-var-${id}`, "aria-label": d.nombre + (d.tecla ? ` (${d.tecla})` : ""),
        "aria-pressed": String(id === a),
      }, icono(d));
      b.addEventListener("click", () => { this.elegir(grupo, id); this.lienzo.canvas.focus({ preventScroll: true }); });
      b.addEventListener("pointerenter", () => this.globo.mostrar(b, d.nombre, d.tecla || undefined));
      b.addEventListener("pointerleave", () => this.globo.quitar());
      rejilla.append(b);
    }
    const panel = h("div", { clase: "sf-tarjeta sfr-desplegable", "data-testid": "rail-desplegable", "data-grupo": grupo, role: "group", "aria-label": `Variantes: ${grupo}` }, rejilla);
    if (esTinta) {
      const extra = a === "eraser"
        ? crearPanelGoma()
        : crearPanelTinta({ marcador: a === "highlighter", tema: () => this.tema });
      this.limpiarPanel = extra.destruir;
      panel.append(extra.nodo);
    }
    this.raiz.append(panel);
    const rr = this.raiz.getBoundingClientRect(), br = boton.getBoundingClientRect(), tr = this.tarjeta.getBoundingClientRect();
    panel.style.left = `${tr.right - rr.left + 6}px`;
    const alto = panel.offsetHeight;
    panel.style.top = `${Math.max(8, Math.min(br.top - rr.top, rr.height - alto - 8))}px`;
    this.desplegable = panel;
  }
}
