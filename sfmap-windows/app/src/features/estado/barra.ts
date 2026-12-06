import { teclasPara } from "../plataforma";
import { aplicarVariables, instalarCromo, svgIcono } from "../barra-contextual";
import { ajustesDe, FONDOS } from "../ajustes";
import { guardadoDe, type InfoGuardado } from "../guardado";
import type { Lienzo } from "../lienzo";
import { temaDe, type ModoFondo } from "../tema";
import { detalleSello, NIVELES_ZOOM, nivelActual, selloDe, textoMensaje, textoZoom, zoomNominal, type Sello } from "./reglas";


const CSS = `
.sfe-barra{right:14px;bottom:14px;height:54px;padding:0 8px 0 0;display:flex;align-items:center;gap:2px;border-radius:12px;user-select:none;-webkit-user-select:none;
  font-family:var(--sf-fuente);color:var(--sf-texto);z-index:30}
.sfe-barra,.sfe-barra *{box-sizing:border-box}
.sfe-sello-celda{flex:none;width:31px;height:36px;display:flex;align-items:center;justify-content:center}
.sfe-sello{display:block;width:9px;height:9px;border-radius:4.5px;background:var(--sfe-sello);transition:background-color .25s ease-out}
.sfe-barra .sf-boton{width:36px;height:36px;border-radius:9px}
.sfe-barra .sf-boton:disabled{opacity:.35;background:transparent}
.sfe-surco{flex:none;width:7px;height:20px;position:relative}
.sfe-surco::before{content:"";position:absolute;left:2.5px;top:0;width:1px;height:20px;background:var(--sf-bisel-borde)}
.sfe-surco::after{content:"";position:absolute;left:3.5px;top:0;width:1px;height:20px;background:var(--sf-filo-surco)}
.sfe-barra .sf-boton.sfe-zoom{width:62px;height:30px;margin:3px 0;border-radius:6px;background:var(--sf-bisel-bot);border:1px solid var(--sf-bisel-borde);
  box-shadow:inset 0 1px 0 var(--sf-visor-linea);font:700 13px/1 var(--sf-mono);color:var(--sf-texto)}
.sfe-barra .sf-boton.sfe-zoom:hover{background:var(--sf-bisel-bot);filter:brightness(1.06)}
.sfe-barra .sf-boton.sfe-zoom[data-nominal="false"]{color:var(--sfe-oro)}
.sfe-menu{bottom:calc(100% + 6px);padding:5px;border-radius:11px;display:flex;flex-direction:column;gap:2px;z-index:2}
.sfe-menu .sf-boton{width:100%;height:30px;justify-content:flex-start;padding:0 10px;border-radius:7px;font:600 12px/1 var(--sf-fuente)}
.sfe-menu .sf-boton .sfe-vacio{width:18px;flex:none}
.sfe-menu[data-menu="zoom"] .sf-boton{font-family:var(--sf-mono);font-weight:700}
`;

function instalarCss(): void {
  if (document.getElementById("sfe-css")) return;
  const s = document.createElement("style");
  s.id = "sfe-css";
  s.textContent = CSS;
  document.head.appendChild(s);
}

const el = <K extends keyof HTMLElementTagNameMap>(tag: K, attrs: Record<string, string> = {}, ...hijos: (Node | string)[]): HTMLElementTagNameMap[K] => {
  const n = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) n.setAttribute(k, v);
  n.append(...hijos);
  return n;
};

export class BarraEstado {
  readonly raiz: HTMLElement;
  private sello: Sello = "guardado";
  private _mensaje = "";
  private esError = false;
  private soloLectura = false;
  private detalleGuardado = "";
  private punto: HTMLElement;
  private bDeshacer: HTMLButtonElement;
  private bRehacer: HTMLButtonElement;
  private bFondo: HTMLButtonElement;
  private bZoom: HTMLButtonElement;
  private bCompilar: HTMLButtonElement;
  private alRecompilar: (() => void) | null = null;
  private menu: HTMLElement | null = null;
  private quitar: (() => void)[] = [];
  private temaVisto: unknown;

  constructor(private lienzo: Lienzo, soloLectura: Promise<boolean>) {
    instalarCromo();
    instalarCss();
    const boton = (id: string, nombre: string, icono: string, alPulsar: () => void): HTMLButtonElement => {
      const b = el("button", { type: "button", class: "sf-boton", "aria-label": nombre, title: nombre, "data-testid": `estado-${id}` });
      b.innerHTML = svgIcono(icono, 20);
      b.addEventListener("click", alPulsar);
      return b;
    };
    this.punto = el("span", { class: "sfe-sello", role: "img", "data-testid": "estado-sello" });
    this.bDeshacer = boton("deshacer", teclasPara("Deshacer  Ctrl+Z"), "deshacer", () => { this.lienzo.deshacer(); this.alDocumento(); });
    this.bRehacer = boton("rehacer", teclasPara("Rehacer  Ctrl+Mayús+Z"), "rehacer", () => { this.lienzo.rehacer(); this.alDocumento(); });
    this.bFondo = boton("fondo", "Vista del lienzo", "fondoPuntos", () => this.alternarMenu("fondo"));
    this.bFondo.setAttribute("aria-haspopup", "menu");
    this.bZoom = el("button", { type: "button", class: "sf-boton sfe-zoom", "aria-label": "Nivel de zoom", title: "Nivel de zoom", "aria-haspopup": "menu", "data-testid": "estado-zoom" });
    this.bZoom.addEventListener("click", () => this.alternarMenu("zoom"));
    const encuadrar = boton("encuadrar", "Encuadrar  Mayús+1", "encuadrar", () => this.lienzo.encuadrar());
    this.bCompilar = boton("recompilar", "Recompilar la región gobernada", "compilar", () => this.alRecompilar?.());
    this.bCompilar.style.display = "none";
    this.raiz = el("div", { class: "sf-tarjeta sfe-barra", role: "toolbar", "aria-label": "Barra de estado", "data-testid": "estado" },
      el("span", { class: "sfe-sello-celda" }, this.punto), this.bDeshacer, this.bRehacer, el("i", { class: "sfe-surco", "aria-hidden": "true" }),
      this.bFondo, el("i", { class: "sfe-surco", "aria-hidden": "true" }), this.bZoom, encuadrar, this.bCompilar);
    lienzo.contenedor.append(this.raiz);

    const info = guardadoDe(lienzo)?.info;
    if (info) this.alGuardado(info);
    this.temaVisto = lienzo.tema;
    this.aplicarTema();
    this.refrescar();
    void soloLectura.then((v) => { this.soloLectura = v; });

    const alGuardadoEv = (ev: Event) => this.alGuardado((ev as CustomEvent<InfoGuardado>).detail);
    const alDecir = (ev: Event) => {
      const d = (ev as CustomEvent<{ texto: string; error: boolean; manejado: boolean }>).detail;
      d.manejado = true;
      this.decir(d.texto ?? "", !!d.error);
    };
    window.addEventListener("sfmap:guardado", alGuardadoEv);
    window.addEventListener("sfmap:decir", alDecir);
    const alSalir = () => this.cerrarMenu();
    window.addEventListener("blur", alSalir);
    const fuera = (ev: PointerEvent) => { if (this.menu && !this.menu.contains(ev.target as Node) && !this.bFondo.contains(ev.target as Node) && !this.bZoom.contains(ev.target as Node)) this.cerrarMenu(); };
    document.addEventListener("pointerdown", fuera, true);
    this.quitar.push(
      () => { window.removeEventListener("sfmap:guardado", alGuardadoEv); window.removeEventListener("sfmap:decir", alDecir); window.removeEventListener("blur", alSalir); document.removeEventListener("pointerdown", fuera, true); },
      lienzo.on("camara", () => this.pintarZoom()),
      lienzo.on("documento", () => this.alDocumento()),
      lienzo.on("pagina", () => this.alDocumento()),
      lienzo.on("seleccion", () => this.alDocumento()),
      lienzo.on("cuadro", () => {
        if (lienzo.tema === this.temaVisto) return;
        this.temaVisto = lienzo.tema;
        this.aplicarTema();
      }),
    );
    const aj = ajustesDe(lienzo);
    if (aj) this.quitar.push(aj.preferencias.alCambiar((c) => { if (c === "fondo") this.pintarFondo(); }));
    this.pintarFondo();
  }

  destruir(): void {
    for (const q of this.quitar) q();
    this.raiz.remove();
  }

  get mensaje(): string { return this._mensaje; }

  ponerRecompilar(f: (() => void) | null): void {
    this.alRecompilar = f;
    this.bCompilar.style.display = f ? "" : "none";
  }

  cerrarMenu(): void {
    this.menu?.remove();
    this.menu = null;
    this.bFondo.setAttribute("aria-expanded", "false");
    this.bZoom.setAttribute("aria-expanded", "false");
  }
  get menuAbierto(): "fondo" | "zoom" | null { return (this.menu?.dataset.menu as "fondo" | "zoom" | undefined) ?? null; }

  private decir(texto: string, error: boolean): void {
    this._mensaje = textoMensaje(texto, this.soloLectura);
    this.esError = error;
    this.pintarSello();
  }

  private alGuardado(info: InfoGuardado): void {
    this.sello = selloDe(info.estado);
    this.detalleGuardado = info.detalle ?? "";
    this.pintarSello();
  }

  private pintarSello(): void {
    const t = temaDe(this.lienzo.tema);
    const error = this.esError || this.sello === "error";
    const color = error ? t.roles.risk.trazo.color : this.sello === "pendiente" ? t.oro : t.acento;
    this.raiz.style.setProperty("--sfe-sello", color);
    const detalle = detalleSello(this.sello, this.esError, this._mensaje || (this.sello === "error" ? this.detalleGuardado : ""));
    this.punto.title = detalle;
    this.punto.setAttribute("aria-label", detalle);
    this.punto.dataset.estado = error ? "error" : this.sello;
  }

  private alDocumento(): void {
    this.bDeshacer.disabled = !this.lienzo.puedeDeshacer;
    this.bRehacer.disabled = !this.lienzo.puedeRehacer;
    this.pintarZoom();
  }

  private pintarZoom(): void {
    const z = this.lienzo.camara.zoom;
    this.bZoom.textContent = textoZoom(z);
    this.bZoom.dataset.nominal = String(zoomNominal(z));
  }

  private refrescar(): void { this.alDocumento(); this.pintarSello(); }

  private pintarFondo(): void {
    const f = ajustesDe(this.lienzo)?.preferencias.fondo ?? "puntos";
    const icono = f === "liso" ? "fondoLiso" : f === "cuadricula" ? "fondoCuadricula" : "fondoPuntos";
    this.bFondo.innerHTML = svgIcono(icono, 20);
    this.bFondo.dataset.fondo = f;
    if (this.menu?.dataset.menu === "fondo") this.abrirMenu("fondo");
  }

  private aplicarTema(): void {
    const t = temaDe(this.lienzo.tema);
    aplicarVariables(this.raiz, t);
    this.raiz.style.setProperty("--sfe-oro", t.oro);
    this.pintarSello();
  }

  private alternarMenu(cual: "fondo" | "zoom"): void {
    if (this.menu?.dataset.menu === cual) this.cerrarMenu();
    else this.abrirMenu(cual);
  }

  private abrirMenu(cual: "fondo" | "zoom"): void {
    this.cerrarMenu();
    const ancla = cual === "fondo" ? this.bFondo : this.bZoom;
    const fila = (id: string, texto: string, marcada: boolean, icono: string | null, alElegir: () => void) => {
      const b = el("button", { type: "button", class: "sf-boton" + (marcada ? " sf-activo" : ""), role: "menuitemradio", "aria-checked": String(marcada), "data-testid": id }, texto);
      if (icono) b.prepend(Object.assign(el("span", { class: "sfe-ico" }), { innerHTML: svgIcono(icono, 18) }));
      b.addEventListener("click", () => { this.cerrarMenu(); alElegir(); });
      return b;
    };
    const m = el("div", { class: "sf-tarjeta sfe-menu", role: "menu", "aria-label": cual === "fondo" ? "Vista del lienzo" : "Nivel de zoom", "data-menu": cual, "data-testid": `estado-menu-${cual}` });
    if (cual === "fondo") {
      const aj = ajustesDe(this.lienzo)?.preferencias;
      for (const f of FONDOS) {
        const icono = f.id === "liso" ? "fondoLiso" : f.id === "cuadricula" ? "fondoCuadricula" : "fondoPuntos";
        m.append(fila(`estado-fondo-${f.id}`, f.nombre, aj?.fondo === f.id, icono, () => aj?.ponerFondo(f.id as ModoFondo)));
      }
      m.style.width = "150px";
    } else {
      const z = this.lienzo.camara.zoom;
      for (const n of NIVELES_ZOOM) m.append(fila(`estado-nivel-${Math.round(n * 100)}`, `${Math.round(n * 100)}%`, nivelActual(z, n), null, () => this.lienzo.camara.zoomA(n)));
      m.style.width = "110px";
    }
    this.raiz.append(m);
    const x = ancla.offsetLeft + ancla.offsetWidth / 2 - m.offsetWidth / 2;
    m.style.left = `${Math.max(0, Math.min(x, this.raiz.offsetWidth - m.offsetWidth))}px`;
    ancla.setAttribute("aria-expanded", "true");
    this.menu = m;
  }
}
