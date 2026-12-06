import { teclasPara } from "../plataforma";
import { el, type Elemento, type Json } from "../modelo";
import { cajaVisual, igualJson, type Lienzo, type Rect } from "../lienzo";
import { centroGiro } from "../superposiciones";
import { cajaCamino } from "../pintor-conector";
import { contornoDe, radioDe, rellenoDe, temaDe, type Tema } from "../tema";
import {
  agrupar, apilar, aplicarParche, aplicarTipografia, borrar, desagrupar, duplicar, fijarAnclaje, NOMBRE_MOVIMIENTO, ponerColor,
  ponerTrazo, type Movimiento, type Tipografia,
} from "./acciones";
import { accionBarra } from "./acciones-externas";
import { colocarBarra, colocarPanel, conservarOrigen, type Marco } from "./colocacion";
import { aplicarVariables, instalarCromo } from "./cromo";
import { crearDeslizador } from "./deslizador";
import { en, enPanel, h, svgNodo } from "./dom";
import { Recientes } from "./espectro";
import { Globo } from "./globo";
import { svgIcono } from "./iconos";
import * as L from "./lectura";
import { crearMedidor, primitivasCanvas, type MedidorBarra } from "./medidor";
import { iconoDom, muestraDeRol, muestraDeTinte } from "./muestras";
import {
  ALINEACIONES, CLASES, ESTILOS_LINEA, FAMILIAS, FORMAS, NOMBRE_FORMA, PESOS, PUNTAS, RELLENOS, RESALTADOS, ROLES, RUTAS, TAMANO_INICIAL,
  TAMANO_MAX, TAMANO_MIN, TINTES, TRAZOS, type Muestra,
} from "./paletas";
import { acomodarSeleccion } from "../acomodar";
import { planDe, type Pieza, type PiezaBoton } from "./plan";
import { altoPaleta, ANCHO_PALETA, crearPaleta, type VistaPaleta } from "./vista-paleta";
import { fuenteCss } from "../pintor-texto";


const GIRO_AGARRE_PX = 13;
const AIRE_ARRIBA = -centroGiro({ x: 0, y: 0, width: 0, height: 0 }, 1).y + GIRO_AGARRE_PX + 4;

interface FilaMas { id: string; nombre: string; icono: string; tecla: string; peligro?: boolean; accion: () => void }
interface PanelAbierto { id: string; nodo: HTMLElement; boton: HTMLElement | null }

export class BarraContextual {
  readonly raiz: HTMLElement;
  private barra: HTMLElement;
  private globo: Globo;
  private panel: PanelAbierto | null = null;
  private paleta: VistaPaleta | null = null;
  private firma = "";
  private planJson = "";
  private temaActual: unknown = undefined;
  private propio = false;
  private quitar: (() => void)[] = [];
  private readonly recientes: Recientes;
  private medidor: MedidorBarra | null = null;

  constructor(private lienzo: Lienzo, op: { recientes?: Recientes; medidor?: MedidorBarra } = {}) {
    instalarCromo();
    this.recientes = op.recientes ?? new Recientes();
    this.medidor = op.medidor ?? null;
    this.raiz = h("div", { clase: "sf-raiz", "data-testid": "capa-barra" });
    this.barra = h("div", {
      clase: "sf-barra", role: "toolbar", "aria-label": "Barra contextual", "data-testid": "barra-contextual", hidden: true,
    });
    this.raiz.append(this.barra);
    this.globo = new Globo(this.raiz);
    this.raiz.addEventListener("contextmenu", (ev) => ev.preventDefault());
    this.raiz.addEventListener("wheel", (ev) => { if (ev.ctrlKey) ev.preventDefault(); }, { passive: false });
    const esc = (ev: KeyboardEvent) => { if (ev.key === "Escape" && this.panel) { this.cerrarPanel(); ev.preventDefault(); ev.stopImmediatePropagation(); } };
    window.addEventListener("keydown", esc, true);
    const alSalir = () => this.cerrarPanel();
    window.addEventListener("blur", alSalir);
    this.quitar.push(() => window.removeEventListener("keydown", esc, true), () => window.removeEventListener("blur", alSalir));
    lienzo.contenedor.append(this.raiz);
    this.temaActual = lienzo.tema;
    aplicarVariables(this.raiz, this.tema);

    this.quitar.push(
      lienzo.on("seleccion", () => this.refrescar()),
      lienzo.on("documento", () => this.refrescar(this.propio)),
      lienzo.on("camara", () => this.refrescar()),
      lienzo.on("pagina", () => this.refrescar()),
      lienzo.on("cuadro", () => { if (lienzo.tema !== this.temaActual) this.refrescar(); }),
    );
    this.refrescar();
  }

  destruir(): void {
    for (const q of this.quitar) q();
    this.raiz.remove();
  }


  private get tema(): Tema { return temaDe(this.lienzo.tema); }
  private get med(): MedidorBarra { return (this.medidor ??= crearMedidor(primitivasCanvas())); }

  private seleccion(): Elemento[] {
    const ids = this.lienzo.seleccion.conjunto;
    return this.lienzo.elementos.filter((e) => ids.has(el.id(e)));
  }
  private get ids(): Set<string> { return new Set(this.lienzo.seleccion.lista); }

  get hayPanelAbierto(): boolean { return this.panel !== null; }
  get panelAbierto(): string | null { return this.panel?.id ?? null; }
  get paletaAbierta(): VistaPaleta | null { return this.paleta; }


  refrescar(conservar = false): void {
    const sel = this.seleccion();
    if (sel.length === 0) { this.ocultar(); return; }
    const t = this.tema;
    const firma = sel.map(el.id).sort().join(",");
    const mismaSel = firma === this.firma && this.lienzo.tema === this.temaActual;
    const antes = this.origen();
    if (this.panel && mismaSel) { this.colocar(); this.restaurar(antes, conservar); return; }
    const plan = planDe(sel, t);
    const json = JSON.stringify(plan);
    if (!this.panel && mismaSel && json === this.planJson && !this.barra.hidden) { this.colocar(); this.restaurar(antes, conservar); return; }

    this.firma = firma;
    this.planJson = json;
    this.temaActual = this.lienzo.tema;
    aplicarVariables(this.raiz, t);
    this.cerrarPanel(false);
    this.globo.quitar();
    this.barra.replaceChildren(...plan.map((p) => this.piezaDom(p, t)));
    this.barra.hidden = false;
    this.colocar();
    this.restaurar(antes, conservar);
  }

  private ocultar(): void {
    this.barra.hidden = true;
    this.cerrarPanel(false);
    this.globo.quitar();
    this.firma = "";
    this.planJson = "";
  }

  private origen(): Marco {
    return { x: parseFloat(this.barra.style.left) || 0, y: parseFloat(this.barra.style.top) || 0 };
  }

  private viewport() { return { w: this.lienzo.contenedor.clientWidth, h: this.lienzo.contenedor.clientHeight }; }

  private colocar(): void {
    const sel = this.seleccion();
    if (sel.length === 0) return;
    let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
    for (const e of sel) {
      const c = cajaDe(e);
      x0 = Math.min(x0, c.x); y0 = Math.min(y0, c.y); x1 = Math.max(x1, c.x + c.width); y1 = Math.max(y1, c.y + c.height);
    }
    const { w, h: alto } = this.viewport();
    const cam = this.lienzo.camara;
    const m = colocarBarra({ x: x0, y: y0, w: x1 - x0, h: y1 - y0 }, { x: cam.x, y: cam.y, zoom: cam.zoom }, w, alto, this.barra.offsetWidth, AIRE_ARRIBA);
    this.barra.style.left = `${m.x}px`;
    this.barra.style.top = `${m.y}px`;
  }

  private restaurar(antes: Marco, conservar: boolean): void {
    if (!conservar) return;
    const { w, h: alto } = this.viewport();
    const m = conservarOrigen(antes, w, alto, this.barra.offsetWidth);
    this.barra.style.left = `${m.x}px`;
    this.barra.style.top = `${m.y}px`;
  }


  private piezaDom(p: Pieza, t: Tema): HTMLElement {
    switch (p.k) {
      case "sep": return h("div", { clase: "sf-sep", role: "separator", "aria-orientation": "vertical" });
      case "texto": return h("span", { clase: "sf-etq", "data-testid": "barra-conteo" }, p.texto);
      case "tamano": return this.campoTamano(p.valor);
      case "campo": return this.campoEtiqueta(p.valor, p.marcador, p.etiqueta);
      case "boton": return this.botonDom(p, t);
    }
  }

  private botonDom(p: PiezaBoton, t: Tema): HTMLElement {
    const b = h("button", {
      type: "button", clase: `sf-boton${p.texto ? " sf-boton--texto" : ""}${p.texto && p.icono ? " sf-boton--mixto" : ""}`, "aria-label": p.etiqueta, "data-testid": `barra-${p.id}`,
      "data-panel": p.panel ? p.id : undefined, "aria-haspopup": p.panel ? "dialog" : undefined, "aria-expanded": p.panel ? "false" : undefined,
      "aria-pressed": !p.panel && p.activo !== undefined ? String(p.activo) : undefined,
      "data-informativo": p.informativo ? "" : undefined,
    });
    if (p.ancho && !p.texto) b.style.width = `${p.ancho}px`;
    if (p.icono) b.append(iconoDom(p.icono, t));
    if (p.texto) b.append(h("span", {}, p.texto));
    if (p.activo && p.panel) b.classList.add("sf-activo");
    if (p.acento) Object.assign(b.style, { background: "var(--sf-acento)", color: "#fff", borderRadius: "5px" });
    this.cablear(b, p.globo, p.tecla);
    if (!p.informativo) b.addEventListener("click", () => this.alPulsar(p.id, b));
    return b;
  }

  private cablear(b: HTMLElement, globo?: string, tecla?: string): void {
    b.addEventListener("pointerdown", (ev) => { ev.preventDefault(); this.globo.quitar(); });
    if (globo) {
      b.addEventListener("pointerenter", () => this.globo.mostrar(b, globo, tecla));
      b.addEventListener("pointerleave", () => this.globo.quitar());
    }
  }

  private campoTamano(valor: number | null): HTMLElement {
    const entrada = h("input", {
      type: "text", inputmode: "numeric", role: "spinbutton", "aria-label": "Tamaño de letra", placeholder: "—", "data-testid": "barra-tamano",
      "aria-valuemin": TAMANO_MIN, "aria-valuemax": TAMANO_MAX, "aria-valuenow": valor ?? undefined, autocomplete: "off", spellcheck: "false",
    }) as HTMLInputElement;
    entrada.value = valor === null ? "" : String(valor);
    const aplicar = (v: number) => { entrada.value = String(v); this.tipografia({ tamano: v }); };
    const confirmar = () => {
      const n = Number(entrada.value.replace(/\D/g, "") || 0);
      if (n >= TAMANO_MIN && n <= TAMANO_MAX) { if (n !== valor) { valor = n; aplicar(n); } } else entrada.value = valor === null ? "" : String(valor);
    };
    entrada.addEventListener("change", confirmar);
    entrada.addEventListener("keydown", (ev) => {
      ev.stopPropagation();
      if (ev.key === "Enter") { ev.preventDefault(); confirmar(); entrada.blur(); }
      else if (ev.key === "ArrowUp" || ev.key === "ArrowDown") { ev.preventDefault(); escalon(ev.key === "ArrowUp" ? 1 : -1); }
    });
    const escalon = (d: number) => {
      const actual = Number(entrada.value) || (valor ?? TAMANO_INICIAL);
      const v = Math.max(TAMANO_MIN, Math.min(TAMANO_MAX, actual + d));
      valor = v;
      aplicar(v);
    };
    const flecha = (id: string, nombre: string, icono: string, d: number) => {
      const b = h("button", { type: "button", clase: `sf-boton ${id}`, "aria-label": nombre, "data-testid": `barra-tamano-${id === "sf-sube" ? "sube" : "baja"}` });
      b.append(svgNodo(svgIcono(icono, 12)));
      b.addEventListener("pointerdown", (ev) => ev.preventDefault());
      b.addEventListener("click", () => escalon(d));
      return b;
    };
    return h("div", { clase: "sf-tamano", role: "group", "aria-label": "Tamaño de letra" }, entrada,
      flecha("sf-sube", "Subir el tamaño de letra", "chevronArriba", 1), flecha("sf-baja", "Bajar el tamaño de letra", "chevronAbajo", -1));
  }

  private campoEtiqueta(valor: string, marcador: string, etiqueta: string): HTMLElement {
    const c = h("input", {
      type: "text", clase: "sf-campo", placeholder: marcador, "aria-label": etiqueta, "data-testid": "barra-etiqueta", autocomplete: "off", spellcheck: "false",
    }) as HTMLInputElement;
    c.value = valor;
    const confirmar = () => this.parche("cambiar", { label: c.value }, (e) => el.tipo(e) === "connector");
    c.addEventListener("change", confirmar);
    c.addEventListener("keydown", (ev) => {
      ev.stopPropagation();
      if (ev.key === "Enter") { ev.preventDefault(); c.blur(); }
    });
    return c;
  }


  private alPulsar(id: string, b: HTMLElement): void {
    const sel = this.seleccion();
    if (sel.length === 0) return;
    const t = this.tema;
    const figs = L.figuras(sel), letras = L.conLetras(sel);
    switch (id) {
      case "forma": return this.panelForma(b);
      case "rol": return this.panelRol(b);
      case "familia": return this.panelFamilia(b);
      case "alinear": return this.panelAlinear(b);
      case "negrita": {
        const negrita = (L.estiloComun(sel).peso ?? 400) >= 600;
        return this.tipografia({ peso: negrita ? 400 : 700 });
      }
      case "color-texto": {
        const base = letras.length ? letras : sel;
        return this.panelColor("texto", "Color del texto", b, { muestras: TRAZOS, valor: L.comun(base, L.colorTexto) ?? null, efectivo: t.cuerpoTexto },
          (c) => this.colorCampos({ text: c }));
      }
      case "resaltar": {
        const base = letras.length ? letras : sel;
        return this.panelColor("resaltar", "Resaltado", b,
          { muestras: RESALTADOS, valor: L.comun(base, L.resaltado) ?? null, conMarca: false, efectivo: "#ffe050", alfa: 0.55 },
          (c) => this.colorCampos({ highlight: c }));
      }
      case "contorno": return this.panelContorno(b);
      case "relleno": {
        const ef = figs.length ? rellenoDe(figs[0], t) : t.lienzo;
        return this.panelColor("relleno", "Relleno", b, {
          muestras: RELLENOS, valor: L.comun(figs, L.relleno) ?? null, redondo: true, efectivo: ef, puntoNuevo: { x: 0.3, y: 0 },
          nota: "Un color elegido a mano deja de seguir al tema. Vuelve a la primera casilla para devolvérselo al rol.",
        }, (c) => this.colorCampos({ fill: c }));
      }
      case "tinte": return this.panelTinte(b);
      case "color-tinta":
        return this.panelColor("tinta", "Tinta", b, { muestras: TRAZOS, valor: L.comun(sel, el.colorTinta) ?? null, redondo: true, efectivo: t.tinta },
          (c) => this.parche("cambiar", { color: c ?? undefined }, (e) => el.tipo(e) === "ink"));
      case "grosor-3": case "grosor-6": case "grosor-12":
        return this.parche("cambiar", { size: Number(id.slice(7)) }, (e) => el.tipo(e) === "ink");
      case "ruta": return this.menuSimple("ruta", "Ruta", b, RUTAS, L.ruteo(sel[0]), (k) => `ruta:${k}`, (r) => {
        this.parche("cambiar", { routing: r, waypoints: undefined }, (e) => el.tipo(e) === "connector");
        this.cerrarPanel();
      });
      case "clase": return this.menuSimple("clase", "Clase de relación", b, CLASES, L.claseArista(sel[0]), (k) => `clase:${k}`, (k) => {
        this.parche("cambiar", { kind: k }, (e) => el.tipo(e) === "connector");
        this.cerrarPanel();
      });
      case "punta-ini": return this.menuSimple("ini", "Punta de inicio", b, PUNTAS, L.puntaInicio(sel[0]), (k) => `punta:${k}:inv`, (k) => {
        this.parche("cambiar", { headStart: k }, (e) => el.tipo(e) === "connector");
        this.cerrarPanel();
      });
      case "punta-fin": return this.menuSimple("fin", "Punta de fin", b, PUNTAS, L.puntaFin(sel[0]), (k) => `punta:${k}`, (k) => {
        this.parche("cambiar", { headEnd: k, arrowEnd: k !== "ninguna" }, (e) => el.tipo(e) === "connector");
        this.cerrarPanel();
      });
      case "anclaje": {
        const fijar = !L.anclajeFijo(sel[0]);
        return this.editar(fijar ? "fijar anclaje" : "soltar anclaje", (els, ids) => fijarAnclaje(els, ids, fijar), true);
      }
      case "enlace": return this.panelEnlace(b, L.comun(sel, L.enlace));
      case "candado": {
        const bloqueado = sel.some(el.bloqueado);
        return this.parche("cambiar", { locked: !bloqueado }, undefined);
      }
      case "acomodar": { acomodarSeleccion(this.lienzo); return; }
      case "mas": return this.panelMas(b);
    }
  }

  private editar(etiqueta: string, fn: (els: readonly Elemento[], ids: Set<string>) => Elemento[], propio = true): void {
    const ids = this.ids;
    this.propio = propio;
    try { this.lienzo.editar(etiqueta, (els) => sinSelloSolo(els, fn(els, ids))); } finally { this.propio = false; }
  }

  private parche(etiqueta: string, p: Record<string, Json | undefined>, solo: ((e: Elemento) => boolean) | undefined): void {
    this.editar(etiqueta, (els, ids) => aplicarParche(els, ids, p, solo, this.med));
  }

  private tipografia(p: Tipografia): void {
    this.editar("tipografía", (els, ids) => els.map((e) => (ids.has(el.id(e)) ? aplicarTipografia(e, p, this.med) : e)));
  }

  private colorCampos(campos: Record<string, string | null>): void {
    this.editar("color", (els, ids) => ponerColor(els, ids, campos));
  }

  private trazo(t: { style?: string; width?: number; radius?: number }): void {
    this.editar("trazo", (els, ids) => ponerTrazo(els, ids, t));
  }

  private apilar(m: Movimiento): void { this.editar(NOMBRE_MOVIMIENTO[m], (els, ids) => apilar(els, ids, m), false); }


  cerrarPanel(reconstruir = true): void {
    if (!this.panel) return;
    this.panel.nodo.remove();
    this.panel.boton?.setAttribute("aria-expanded", "false");
    this.panel.boton?.classList.remove("sf-activo");
    this.panel = null;
    this.paleta = null;
    if (reconstruir) this.refrescar(true);
  }

  abrirPanelDePrueba(id: string): void {
    const b = this.barra.querySelector<HTMLElement>(`[data-panel="${id}"]`);
    if (b) b.click();
  }

  private abrirPanel(id: string, titulo: string, boton: HTMLElement | null, ancho: number, alto: number, desdeX: number, llenar: (v: HTMLElement, A: number) => void): void {
    const estaba = this.panel?.id === id;
    this.cerrarPanel(false);
    this.globo.quitar();
    if (estaba) { this.refrescar(true); return; }
    const v = h("div", { clase: "sf-tarjeta", role: "dialog", "aria-label": titulo, "data-testid": `panel-${id}`, "data-panel-id": id });
    Object.assign(v.style, { width: `${ancho}px`, height: `${alto}px` });
    llenar(v, alto);
    const { w, h: ah } = this.viewport();
    const o = this.origen();
    const pos = colocarPanel({ x: o.x, y: o.y, w: this.barra.offsetWidth }, ancho, alto, desdeX, w, ah);
    v.style.left = `${pos.x}px`;
    v.style.top = `${pos.y}px`;
    this.raiz.append(v);
    boton?.setAttribute("aria-expanded", "true");
    boton?.classList.add("sf-activo");
    this.panel = { id, nodo: v, boton };
  }

  private rotulo(texto: string, x: number, yTop: number): HTMLElement {
    return en(h("div", { clase: "sf-rotulo" }, texto.toUpperCase()), x, yTop);
  }

  private botonPanel(o: {
    testid: string; etiqueta: string; icono?: Element | null; texto?: string; teclas?: string; activo?: boolean; peligro?: boolean; fila?: boolean;
    estiloTexto?: Partial<CSSStyleDeclaration>; alPulsar: () => void;
  }): HTMLElement {
    const b = h("button", {
      type: "button", clase: `sf-boton${o.fila ? " sf-boton--fila sf-boton--texto" : ""}${o.peligro ? " sf-boton--peligro" : ""}`,
      "aria-label": o.etiqueta, "data-testid": o.testid, "aria-pressed": o.activo === undefined ? undefined : String(o.activo),
      "aria-keyshortcuts": o.teclas,
    });
    if (o.icono) b.append(o.icono);
    if (o.texto !== undefined) {
      const s = h("span", {}, o.texto);
      if (o.estiloTexto) Object.assign(s.style, o.estiloTexto);
      b.append(s);
    }
    if (o.teclas) b.append(h("span", { estilo: "margin-left:auto;font:500 11px var(--sf-fuente);color:var(--sf-pie)" }, teclasPara(o.teclas)));
    b.addEventListener("pointerdown", (ev) => ev.preventDefault());
    b.addEventListener("click", o.alPulsar);
    return b;
  }

  private panelForma(b: HTMLElement): void {
    const figs = L.figuras(this.seleccion());
    const actual = L.comun(figs, el.figura);
    const A = 2 * 38 + 34;
    this.abrirPanel("forma", "Forma", b, 4 * 38 + 16, A, 0, (v) => {
      v.append(enPanel(this.rotulo("Forma", 0, 0), A, 8, 2 * 38 + 12, 120, 13));
      FORMAS.forEach((f, i) => {
        const bt = this.botonPanel({
          testid: `panel-forma-${f}`, etiqueta: NOMBRE_FORMA[f], icono: iconoDom(`figura:${f}`, this.tema), activo: actual === f,
          alPulsar: () => { this.parche("cambiar", { shape: f }, (e) => el.tipo(e) === "shape"); this.cerrarPanel(); },
        });
        enPanel(bt, A, 8 + (i % 4) * 38, 8 + (1 - Math.floor(i / 4)) * 38, 34, 34);
        v.append(bt);
      });
    });
  }

  private panelRol(b: HTMLElement): void {
    const figs = L.figuras(this.seleccion());
    const actual = L.comun(figs, el.rol);
    const A = ROLES.length * 30 + 34;
    this.abrirPanel("rol", "Rol", b, 186, A, 0, (v) => {
      v.append(enPanel(this.rotulo("Rol", 0, 0), A, 8, ROLES.length * 30 + 12, 120, 13));
      ROLES.forEach(([id, nombre], i) => {
        const bt = this.botonPanel({
          testid: `panel-rol-${id}`, etiqueta: nombre, icono: svgNodo(muestraDeRol(id, this.tema)), texto: nombre, fila: true, activo: actual === id,
          alPulsar: () => { this.parche("cambiar", { role: id }, (e) => el.tipo(e) === "shape"); this.cerrarPanel(); },
        });
        enPanel(bt, A, 8, 6 + (ROLES.length - 1 - i) * 30, 170, 30);
        v.append(bt);
      });
    });
  }

  private panelFamilia(b: HTMLElement): void {
    const est = L.estiloComun(this.seleccion());
    const pesos = PESOS[est.familia ?? "montserrat"] ?? PESOS.montserrat;
    const filasPeso = Math.ceil(pesos.length / 4);
    const A = FAMILIAS.length * 32 + filasPeso * 30 + 60;
    this.abrirPanel("familia", "Tipografía", b, 200, A, 0, (v) => {
      FAMILIAS.forEach((f, i) => {
        const activo = est.familia === f.id;
        const bt = this.botonPanel({
          testid: `panel-familia-${f.id}`, etiqueta: f.nombre, texto: f.nombre, fila: true, activo,
          estiloTexto: { font: fuenteCss(f.id, 600, 14, false) },
          alPulsar: () => { this.tipografia({ familia: f.id }); this.cerrarPanel(); },
        });
        enPanel(bt, A, 8, (FAMILIAS.length - 1 - i) * 32 + filasPeso * 30 + 16, 184, 32);
        v.append(bt);
      });
      v.append(enPanel(this.rotulo("Tipografía", 0, 0), A, 8, A - 22, 160, 13));
      v.append(enPanel(this.rotulo("Grosor", 0, 0), A, 8, filasPeso * 30 + 16 + 4, 120, 13));
      pesos.forEach((p, i) => {
        const bt = this.botonPanel({
          testid: `panel-peso-${p}`, etiqueta: `Peso ${p}`, texto: String(p), activo: est.peso === p,
          estiloTexto: { font: `${p} 11px Montserrat, sans-serif` },
          alPulsar: () => this.tipografia({ peso: p }),
        });
        enPanel(bt, A, 8 + (i % 4) * 45, 6 + (filasPeso - 1 - Math.floor(i / 4)) * 30, 42, 26);
        v.append(bt);
      });
    });
  }

  private panelAlinear(b: HTMLElement): void {
    const A = 40;
    this.abrirPanel("alinear", "Alineación", b, 3 * 36 + 14, A, 0, (v) => {
      ALINEACIONES.forEach(([a, nombre], i) => {
        const bt = this.botonPanel({
          testid: `panel-alinear-${a}`, etiqueta: nombre, icono: iconoDom(`alinear:${a}`, this.tema), activo: L.estiloComun(this.seleccion()).alineacion === a,
          alPulsar: () => { this.tipografia({ alineacion: a }); this.cerrarPanel(); },
        });
        enPanel(bt, A, 7 + i * 36, 4, 34, 32);
        v.append(bt);
      });
    });
  }

  private altoNota(texto: string): number {
    const n = h("div", { clase: "sf-nota", estilo: `position:absolute;visibility:hidden;width:${ANCHO_PALETA}px;left:0;top:0` }, texto);
    this.raiz.append(n);
    const alto = Math.ceil(n.getBoundingClientRect().height) + 14;
    n.remove();
    return alto;
  }

  private panelColor(
    id: string, titulo: string, boton: HTMLElement,
    o: { muestras: readonly Muestra[]; valor: string | null; conMarca?: boolean; redondo?: boolean; nota?: string; efectivo?: string; alfa?: number; puntoNuevo?: { x: number; y: number } },
    aplicar: (c: string | null) => void,
  ): void {
    const conMarca = o.conMarca ?? true;
    const ap = altoPaleta(o.muestras.length, conMarca);
    const altoNota = o.nota ? this.altoNota(o.nota) : 0;
    const A = ap + 34 + altoNota;
    this.abrirPanel(id, titulo, boton, 6 * 30 + 22, A, -70, (v) => {
      v.append(enPanel(this.rotulo(titulo, 0, 0), A, 10, A - 22, 170, 13));
      const p = crearPaleta({
        tema: this.tema, muestras: o.muestras, valor: o.valor, recientes: this.recientes, ambito: id, redondo: o.redondo, conMarca,
        efectivo: o.efectivo, alfa: o.alfa, puntoNuevo: o.puntoNuevo,
        alElegir: aplicar,
        alAbrirGesto: () => this.lienzo.abrirGesto(),
        alCerrarGesto: () => this.lienzo.cerrarGesto(titulo.toLowerCase()),
      });
      enPanel(p.el, A, 10, altoNota + 6, ANCHO_PALETA, ap);
      v.append(p.el);
      this.paleta = p;
      if (o.nota) v.append(enPanel(h("div", { clase: "sf-nota" }, o.nota), A, 10, 8, ANCHO_PALETA, altoNota - 14));
    });
  }

  private panelContorno(b: HTMLElement): void {
    const sel = this.seleccion();
    const t = this.tema;
    const traz = L.conTrazo(sel);
    const ref = traz[0];
    const efectivo = ref ? contornoDe(ref, t) : { color: t.cuerpoTexto, grosor: 1.5, estilo: "solid" };
    const radioEf = ref ? radioDe(ref, t) : 12;
    const opacidad = L.comun(sel, el.opacidad) ?? 1;
    const ap = altoPaleta(TRAZOS.length, true);
    const A = ap + 262;
    this.abrirPanel("contorno", "Contorno", b, 236, A, -100, (v) => {
      const arriba = (n: HTMLElement, x: number, top: number, w?: number, hh?: number) => { en(n, x, top, w, hh); v.append(n); return n; };
      arriba(this.rotulo("Estilo", 0, 0), 12, 9);
      const estilos: HTMLElement[] = [];
      ESTILOS_LINEA.forEach(([e, nombre], i) => {
        const bt = this.botonPanel({
          testid: `panel-contorno-${e}`, etiqueta: nombre, icono: iconoDom(`linea:${e}`, t), activo: ((ref && L.estiloLinea(ref)) ?? efectivo.estilo) === e,
          alPulsar: () => {
            this.trazo({ style: e });
            estilos.forEach((n, k) => n.setAttribute("aria-pressed", String(k === i)));
          },
        });
        estilos.push(bt);
        arriba(bt, 12 + i * 71, 32, 68, 30);
      });
      const deslizador = (titulo: string, tope: number, gesto: string, min: number, max: number, paso: number, valor: number, formato: (n: number) => string, aplicar: (n: number) => void) => {
        const et = h("div", { clase: "sf-tit" }, `${titulo} · ${formato(valor)}`);
        arriba(et, 12, tope);
        const d = crearDeslizador({
          minimo: min, maximo: max, paso, valor, etiqueta: titulo,
          alAbrir: () => this.lienzo.abrirGesto(),
          alMover: (n) => { aplicar(n); et.textContent = `${titulo} · ${formato(n)}`; },
          alCerrar: () => this.lienzo.cerrarGesto(gesto),
        });
        arriba(d, 10, tope + 16, 214, 20);
      };
      const grosorVivo = (ref && L.grosorLinea(ref)) ?? efectivo.grosor;
      deslizador("Grosor", 80, "grosor", 0, 12, 0.5, grosorVivo, (n) => n.toFixed(1), (n) => this.trazo({ width: n }));
      const radioTope = ref ? Math.min(el.ancho(ref), el.alto(ref)) / 2 : 64;
      const radioVivo = Math.min((ref && L.radioEsquina(ref)) ?? radioEf, Math.min(64, radioTope));
      deslizador("Esquinas", 128, "esquinas", 0, 64, 1, radioVivo, (n) => String(Math.round(n)), (n) => this.trazo({ radius: n }));
      deslizador("Opacidad", 176, "opacidad", 0.05, 1, 0.05, opacidad, (n) => String(Math.round(n * 100)),
        (n) => this.parche("cambiar", { opacity: Math.round(n * 100) / 100 }, undefined));
      arriba(this.rotulo("Color del contorno", 0, 0), 12, 215);
      const p = crearPaleta({
        tema: t, muestras: TRAZOS, valor: L.comun(traz, L.contorno) ?? null, recientes: this.recientes, ambito: "contorno", redondo: true,
        efectivo: efectivo.color,
        alElegir: (c) => this.colorCampos({ stroke: c }),
        alAbrirGesto: () => this.lienzo.abrirGesto(),
        alCerrarGesto: () => this.lienzo.cerrarGesto("contorno"),
      });
      arriba(p.el, 12, 254, ANCHO_PALETA, ap);
    });
  }

  private panelTinte(b: HTMLElement): void {
    const secs = L.secciones(this.seleccion());
    const A = 108;
    this.abrirPanel("tinte", "Tinte", b, 7 * 30 + 20, A, -40, (v) => {
      v.append(enPanel(this.rotulo("Tinte", 0, 0), A, 10, 82, 120, 13));
      const botones: HTMLElement[] = [];
      TINTES.forEach((tn, i) => {
        const bt = this.botonPanel({
          testid: `panel-tinte-${tn}`, etiqueta: `Tinte ${tn}`, icono: svgNodo(muestraDeTinte(tn, this.tema)), activo: (secs[0] ? L.tinte(secs[0]) : "neutro") === tn,
          alPulsar: () => {
            this.parche("cambiar", { tint: tn }, (e) => el.tipo(e) === "frame");
            botones.forEach((n, k) => n.setAttribute("aria-pressed", String(k === i)));
          },
        });
        botones.push(bt);
        enPanel(bt, A, 10 + i * 30, 48, 26, 26);
        v.append(bt);
      });
      const recorta = () => { const s = L.secciones(this.seleccion())[0]; return s ? L.recortaSeccion(s) : false; };
      const rec = this.botonPanel({
        testid: "panel-tinte-recortar", etiqueta: "Recortar lo que sobresale", icono: iconoDom("recortar", this.tema), texto: "Recortar lo que sobresale",
        fila: true, activo: recorta(),
        alPulsar: () => {
          this.parche("cambiar", { clip: !recorta() }, (e) => el.tipo(e) === "frame");
          rec.setAttribute("aria-pressed", String(recorta()));
        },
      });
      enPanel(rec, A, 10, 10, 7 * 30, 30);
      v.append(rec);
    });
  }

  private menuSimple(
    id: string, titulo: string, b: HTMLElement, opciones: readonly (readonly [string, string])[], activo: string,
    icono: (k: string) => string, aplicar: (k: string) => void,
  ): void {
    const A = opciones.length * 30 + 34;
    this.abrirPanel(id, titulo, b, 180, A, 0, (v) => {
      v.append(enPanel(this.rotulo(titulo, 0, 0), A, 8, opciones.length * 30 + 12, 160, 13));
      opciones.forEach(([k, nombre], i) => {
        const bt = this.botonPanel({
          testid: `panel-${id}-${k}`, etiqueta: nombre, icono: iconoDom(icono(k), this.tema), texto: nombre, fila: true, activo: k === activo, alPulsar: () => aplicar(k),
        });
        enPanel(bt, A, 8, 6 + (opciones.length - 1 - i) * 30, 164, 30);
        v.append(bt);
      });
    });
  }

  private panelEnlace(b: HTMLElement, actual: string | undefined): void {
    const A = 118;
    this.abrirPanel("enlace", "Enlace", b, 268, A, -110, (v) => {
      v.append(enPanel(this.rotulo("Enlace", 0, 0), A, 10, 92, 120, 13));
      const campo = h("input", {
        type: "text", clase: "sf-entrada", placeholder: "https://…", "aria-label": "Dirección del enlace", "data-testid": "panel-enlace-url", autocomplete: "off", spellcheck: "false",
      }) as HTMLInputElement;
      campo.value = actual ?? "";
      campo.addEventListener("keydown", (ev) => { ev.stopPropagation(); if (ev.key === "Enter") { ev.preventDefault(); guardar.click(); } });
      v.append(enPanel(campo, A, 10, 56, 248, 32));
      const anchoG = actual !== undefined ? 168 : 248;
      const guardar = this.botonPanel({
        testid: "panel-enlace-guardar", etiqueta: "Guardar enlace", texto: "Guardar",
        alPulsar: () => {
          const t = campo.value.trim();
          this.parche("cambiar", { link: t === "" ? undefined : t }, undefined);
          this.cerrarPanel();
        },
      });
      guardar.classList.add("sf-boton--primario");
      enPanel(guardar, A, 10, 20, anchoG, 30);
      v.append(guardar);
      if (actual !== undefined) {
        const quitar = this.botonPanel({
          testid: "panel-enlace-quitar", etiqueta: "Quitar enlace", texto: "Quitar", peligro: true,
          alPulsar: () => { this.parche("cambiar", { link: undefined }, undefined); this.cerrarPanel(); },
        });
        enPanel(quitar, A, 186, 20, 72, 30);
        v.append(quitar);
      }
      v.append(enPanel(h("div", { clase: "sf-nota" }, teclasPara("Aparece una marca en la esquina. Ctrl + clic lo abre.")), A, 10, 2, 248, 14));
      campo.focus({ preventScroll: true });
    });
  }

  private filasMas(sel: readonly Elemento[]): FilaMas[] {
    const ap = (m: Movimiento) => () => this.apilar(m);
    const filas: FilaMas[] = [
      { id: "al-frente", nombre: "Traer al frente", icono: "alFrente", tecla: "Ctrl+Shift+]", accion: ap("alFrente") },
      { id: "adelante", nombre: "Una capa adelante", icono: "alFrente", tecla: "Ctrl+]", accion: ap("adelante") },
      { id: "atras", nombre: "Una capa atrás", icono: "alFondo", tecla: "Ctrl+[", accion: ap("atras") },
      { id: "al-fondo", nombre: "Enviar al fondo", icono: "alFondo", tecla: "Ctrl+Shift+[", accion: ap("alFondo") },
      { id: "duplicar", nombre: "Duplicar", icono: "duplicar", tecla: "Ctrl+D", accion: () => this.duplicar() },
      { id: "eliminar", nombre: "Eliminar", icono: "basura", tecla: "Supr", peligro: true, accion: () => this.eliminar() },
    ];
    if (L.conTexto(sel)) {
      const est = L.estiloComun(sel);
      filas.splice(0, 0, { id: "cursiva", nombre: "Cursiva", icono: "cursiva", tecla: "Ctrl+I", accion: () => this.tipografia({ cursiva: !(est.cursiva ?? false) }) });
      filas.splice(1, 0, { id: "subrayado", nombre: "Subrayado", icono: "subrayado", tecla: "Ctrl+U", accion: () => this.tipografia({ subrayado: !(est.subrayado ?? false) }) });
    }
    if (sel.length === 1 && el.tipo(sel[0]) === "image") {
      filas.splice(0, 0, { id: "recortar", nombre: "Recortar", icono: "recortar", tecla: "Ctrl+K", accion: () => this.recortar() });
    }
    if (sel.length >= 2) {
      filas.splice(4, 0, { id: "agrupar", nombre: "Agrupar", icono: "agrupar", tecla: "Ctrl+G", accion: () => this.editar("agrupar", (els, ids) => agrupar(els, ids), false) });
    }
    if (sel.some((e) => L.grupo(e) !== undefined)) {
      filas.splice(sel.length >= 2 ? 5 : 4, 0, { id: "desagrupar", nombre: "Desagrupar", icono: "desagrupar", tecla: "Ctrl+Shift+G", accion: () => this.editar("desagrupar", (els, ids) => desagrupar(els, ids), false) });
    }
    return filas;
  }

  private panelMas(b: HTMLElement): void {
    const filas = this.filasMas(this.seleccion());
    const A = filas.length * 30 + 16;
    this.abrirPanel("mas", "Más acciones", b, 200, A, this.barra.offsetWidth - 200, (v) => {
      filas.forEach((f, i) => {
        const bt = this.botonPanel({
          testid: `panel-mas-${f.id}`, etiqueta: f.nombre, icono: iconoDom(f.icono, this.tema), texto: f.nombre, teclas: f.tecla, fila: true, peligro: f.peligro,
          alPulsar: () => { f.accion(); this.cerrarPanel(); },
        });
        enPanel(bt, A, 8, 8 + (filas.length - 1 - i) * 30, 184, 30);
        v.append(bt);
      });
    });
  }

  private duplicar(): void {
    let nuevos: string[] = [];
    this.editar("duplicar", (els, ids) => { const r = duplicar(els, ids); nuevos = r.nuevos; return r.els; }, false);
    if (nuevos.length) this.lienzo.seleccion.poner(nuevos);
  }

  private eliminar(): void {
    this.editar("eliminar", (els, ids) => borrar(els, ids), false);
    this.lienzo.seleccion.limpiar();
  }

  private recortar(): void {
    const f = accionBarra("recortar");
    if (f) f();
    else this.lienzo.contenedor.dispatchEvent(new CustomEvent("sfmap-recortar", { detail: { id: this.lienzo.seleccion.lista[0] } }));
  }
}

function cajaDe(e: Elemento): Rect {
  if (el.tipo(e) === "connector") {
    const c = cajaCamino(e);
    if (c) return c;
  }
  return cajaVisual(e);
}

function sinSelloSolo(antes: readonly Elemento[], despues: Elemento[]): Elemento[] {
  const previo = new Map(antes.map((e) => [el.id(e), e] as const));
  return despues.map((n) => {
    const p = previo.get(el.id(n));
    return p && p !== n && igualJson({ ...p, updatedAt: 0 }, { ...n, updatedAt: 0 }) ? p : n;
  });
}
