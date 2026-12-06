import { getVersion } from "@tauri-apps/api/app";
import { getCurrentWindow } from "@tauri-apps/api/window";
import { aplicarVariables, instalarCromo } from "../barra-contextual";
import { ALTO_BANDA, confirmar, lateralDe } from "../lateral";
import type { Lienzo } from "../lienzo";
import { portatilDe } from "../portatil";
import { NOMBRE_APP } from "../marca";
import { temaDe } from "../tema";
import { esMac, teclasPara } from "../plataforma";
import { eventoDeCombo, rotuloDeCombo } from "./combos";
import { GRUPOS, type EntradaMenu, type GrupoMenu } from "./entradas";

const DERECHA_PX = 56;

const CSS = `
.sfm-capa{position:absolute;left:0;right:0;top:0;height:${ALTO_BANDA}px;pointer-events:none;z-index:44;font-family:var(--sf-fuente);color:var(--sf-texto);-webkit-font-smoothing:antialiased}
.sfm-capa,.sfm-capa *{box-sizing:border-box}
.sfm-capa [hidden]{display:none!important}
.sfm-boton{position:absolute;right:${DERECHA_PX}px;top:11px;width:30px;height:30px;min-width:30px;border-radius:8px;pointer-events:auto;display:flex;align-items:center;justify-content:center}
.sfm-menu{position:absolute;right:${DERECHA_PX}px;top:${ALTO_BANDA - 4}px;width:300px;max-height:calc(100vh - ${ALTO_BANDA + 16}px);overflow-y:auto;pointer-events:auto;padding:5px;border-radius:9px;
  background:var(--sf-barra-fondo);border:1px solid var(--sf-barra-borde);box-shadow:0 8px 28px rgba(0,0,0,.22);user-select:none;-webkit-user-select:none}
.sfm-grupo{appearance:none;display:flex;align-items:center;justify-content:space-between;width:100%;height:30px;margin:0;padding:0 10px;border:0;border-radius:6px;background:transparent;
  font:700 9.5px/16px var(--sf-mono);letter-spacing:1.6px;text-transform:uppercase;color:var(--sf-pie);text-align:left;cursor:default}
.sfm-grupo::after{content:"";width:6px;height:6px;border-right:1.5px solid currentColor;border-bottom:1.5px solid currentColor;transform:rotate(45deg) translateY(-2px);opacity:.7}
.sfm-grupo[aria-expanded="true"]{color:var(--sf-acento)}
.sfm-grupo[aria-expanded="true"]::after{transform:rotate(225deg) translateY(-2px)}
.sfm-grupo:hover,.sfm-grupo:focus-visible{background:var(--sf-hover);outline:none}
.sfm-items{padding:0 0 4px}
.sfm-item{appearance:none;display:flex;align-items:center;justify-content:space-between;gap:12px;width:100%;height:28px;margin:0;padding:0 10px;border:0;border-radius:6px;background:transparent;
  font:500 12.5px/18px var(--sf-fuente);color:var(--sf-texto);text-align:left;cursor:default}
.sfm-item:hover,.sfm-item:focus-visible{background:var(--sf-acento);color:#fff;outline:none}
.sfm-item kbd{font:500 11px/16px var(--sf-mono);color:var(--sf-pie);white-space:nowrap}
.sfm-item:hover kbd,.sfm-item:focus-visible kbd{color:rgba(255,255,255,.85)}
.sfm-sep{height:1px;margin:4px 8px;background:var(--sf-bisel-borde);opacity:.7}
`;

function instalarCss(): void {
  if (document.getElementById("sfmenu-css")) return;
  const s = document.createElement("style");
  s.id = "sfmenu-css";
  s.textContent = CSS;
  document.head.appendChild(s);
}

function el<K extends keyof HTMLElementTagNameMap>(tag: K, attrs: Record<string, string> = {}, ...hijos: (Node | string)[]): HTMLElementTagNameMap[K] {
  const n = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) n.setAttribute(k, v);
  n.append(...hijos);
  return n;
}

const ICONO = `<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" aria-hidden="true"><path d="M4 7h16M4 12h16M4 17h16"/></svg>`;

export function lanzarCombo(combo: string): boolean {
  const init = eventoDeCombo(combo);
  const atendido = !window.dispatchEvent(new KeyboardEvent("keydown", init));
  window.dispatchEvent(new KeyboardEvent("keyup", init));
  return atendido;
}

export class MenuApp {
  readonly raiz: HTMLElement;
  private boton: HTMLButtonElement;
  private menu: HTMLElement;
  private grupos = new Map<string, { cabeza: HTMLButtonElement; lista: HTMLElement }>();
  private quitar: Array<() => void> = [];
  private temaVisto: unknown;

  constructor(private lienzo: Lienzo) {
    instalarCromo();
    instalarCss();
    this.boton = el("button", {
      type: "button", class: "sf-boton sfm-boton", "aria-label": `Menú de ${NOMBRE_APP}`, "aria-haspopup": "menu", "aria-expanded": "false",
      "data-testid": "menu-app-boton", title: "Menú",
    });
    this.boton.innerHTML = ICONO;
    this.boton.hidden = esMac();
    this.menu = el("div", { class: "sfm-menu", role: "menu", "aria-label": `Menú de ${NOMBRE_APP}`, "data-testid": "menu-app" });
    this.menu.hidden = true;
    for (const g of GRUPOS) this.menu.append(...this.crearGrupo(g));
    this.raiz = el("div", { class: "sfm-capa", "data-testid": "menu-app-capa" }, this.boton, this.menu);
    lienzo.contenedor.append(this.raiz);
    this.temaVisto = lienzo.tema;
    this.aplicarTema();
    this.boton.addEventListener("click", () => (this.menu.hidden ? this.abrir() : this.cerrar()));
    this.menu.addEventListener("keydown", (ev) => this.alTecla(ev));
    this.raiz.addEventListener("contextmenu", (ev) => ev.preventDefault());
    this.quitar.push(lienzo.on("cuadro", () => {
      if (lienzo.tema === this.temaVisto) return;
      this.temaVisto = lienzo.tema;
      this.aplicarTema();
    }));
  }

  get abierto(): boolean { return !this.menu.hidden; }

  private aplicarTema(): void { aplicarVariables(this.raiz, temaDe(this.lienzo.tema)); }

  private crearGrupo(g: GrupoMenu): HTMLElement[] {
    const cabeza = el("button", {
      type: "button", class: "sfm-grupo", "aria-expanded": "false", "aria-controls": `sfm-lista-${g.id}`, "data-testid": `menu-app-grupo-${g.id}`,
    }, g.titulo);
    const lista = el("div", { class: "sfm-items", role: "group", id: `sfm-lista-${g.id}`, "aria-label": g.titulo });
    lista.hidden = true;
    for (const e of g.entradas) {
      if (e === "---") { lista.append(el("div", { class: "sfm-sep", role: "separator" })); continue; }
      const atajo = e.combo ? rotuloDeCombo(e.combo) : teclasPara(e.rotulo ?? "");
      const b = el("button", { type: "button", class: "sfm-item", role: "menuitem", "data-testid": `menu-app-${e.id}` }, el("span", {}, e.texto));
      if (atajo) {
        b.append(el("kbd", { "aria-hidden": "true" }, atajo));
        b.setAttribute("aria-keyshortcuts", atajo.replace("Mayús", "Shift"));
      }
      b.addEventListener("click", () => { this.cerrar(); setTimeout(() => void this.ejecutar(e), 0); });
      lista.append(b);
    }
    cabeza.addEventListener("click", () => this.abrirGrupo(g.id, cabeza.getAttribute("aria-expanded") !== "true"));
    this.grupos.set(g.id, { cabeza, lista });
    return [cabeza, lista];
  }

  private abrirGrupo(id: string, abrir = true): void {
    for (const [k, g] of this.grupos) {
      const si = abrir && k === id;
      g.cabeza.setAttribute("aria-expanded", String(si));
      g.lista.hidden = !si;
    }
  }

  abrir(grupo = "archivo"): void {
    this.abrirGrupo(grupo);
    this.menu.hidden = false;
    this.boton.setAttribute("aria-expanded", "true");
    document.addEventListener("pointerdown", this.fuera, true);
    window.addEventListener("blur", this.cerrar);
    this.grupos.get(grupo)?.cabeza.focus();
  }

  cerrar = (): void => {
    if (this.menu.hidden) return;
    this.menu.hidden = true;
    this.boton.setAttribute("aria-expanded", "false");
    document.removeEventListener("pointerdown", this.fuera, true);
    window.removeEventListener("blur", this.cerrar);
  };

  private fuera = (ev: PointerEvent): void => {
    if (!this.raiz.contains(ev.target as Node)) this.cerrar();
  };

  private alTecla(ev: KeyboardEvent): void {
    ev.stopPropagation();
    if (ev.key === "Escape") { ev.preventDefault(); this.cerrar(); this.boton.focus(); return; }
    if (ev.key !== "ArrowDown" && ev.key !== "ArrowUp") return;
    ev.preventDefault();
    const filas = [...this.menu.querySelectorAll<HTMLButtonElement>(".sfm-grupo, .sfm-items:not([hidden]) .sfm-item")];
    const i = filas.indexOf(document.activeElement as HTMLButtonElement);
    filas[(i + (ev.key === "ArrowDown" ? 1 : -1) + filas.length) % filas.length]?.focus();
  }

  async ejecutar(e: EntradaMenu): Promise<void> {
    if (e.combo) { lanzarCombo(e.combo); return; }
    switch (e.especial) {
      case "descargar-lienzo": await portatilDe(this.lienzo)?.descargar(false); break;
      case "descargar-plantilla": await portatilDe(this.lienzo)?.descargar(true); break;
      case "acerca": await this.acerca(); break;
      case "salir": await getCurrentWindow().close().catch(() => undefined); break;
    }
  }

  private async acerca(): Promise<void> {
    const capa = lateralDe(this.lienzo)?.vista.modal;
    if (!capa) return;
    const version = await getVersion().catch(() => "");
    await confirmar(capa, {
      titulo: `Acerca de ${NOMBRE_APP}`,
      cuerpo: `${version ? `Versión ${version}. ` : ""}Un lienzo para ordenar ideas, procesos y planes de tu negocio.`,
      botones: [{ texto: "Cerrar", valor: "ok" }], alCancelar: "ok", testid: "dialogo-acerca",
    });
  }

  destruir(): void {
    this.cerrar();
    for (const q of this.quitar) q();
    this.raiz.remove();
  }
}
