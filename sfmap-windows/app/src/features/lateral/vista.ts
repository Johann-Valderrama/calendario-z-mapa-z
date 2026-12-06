import { teclasPara } from "../plataforma";
import { iconoBisel, svgIcono } from "../barra-contextual";
import { temaDe } from "../tema";
import { abrirMenu, type ItemMenu } from "./dialogos";
import { h, svgNodo } from "./dom";
import { aplicarTemaPanel } from "./estilos";
import type { InfoFila, Lateral } from "./lateral";
import { planDe, recortarMedio, type Fila } from "./modelo";
import { clampAncho, guardarAncho } from "./preferencias";

const DOBLE_CLIC_MS = 500;
const DOBLE_CLIC_PX = 4;


export class Vista {
  readonly capa: HTMLElement;
  readonly modal: HTMLElement;
  readonly panel: HTMLElement;
  readonly lista: HTMLElement;
  private titulo: HTMLButtonElement;
  private masLienzo: HTMLButtonElement;
  private masCarpeta: HTMLButtonElement;
  private buscador: HTMLInputElement;
  private limpiar: HTMLButtonElement;
  private agarre: HTMLElement;
  private filasActuales: InfoFila[] = [];
  private editando = false;
  private pendiente = false;
  private ultimaPulsacion: { clave: string; t: number; x: number; y: number; n: number } | null = null;
  private observador: ResizeObserver;

  constructor(private l: Lateral) {
    this.capa = h("div", { clase: "sfl-capa", "data-testid": "capa-lateral" });
    this.modal = h("div", { clase: "sfl-modal", "data-testid": "capa-lateral-modal" });
    this.panel = h("aside", { clase: "sfl-panel", "aria-label": "Espacios", "data-testid": "lateral" });

    this.titulo = h("button", { type: "button", clase: "sfl-titulo", "data-testid": "lateral-titulo" });
    this.titulo.addEventListener("click", () => { if (l.espacio) l.irAEspacio(null); });
    this.masLienzo = h("button", { type: "button", clase: "sf-boton sfl-boton", "aria-label": "Lienzo nuevo", title: teclasPara("Lienzo nuevo  Ctrl+N"), "data-testid": "lateral-nuevo-lienzo" });
    this.masLienzo.append(svgNodo(svgIcono("lienzoMas", 18)));
    this.masLienzo.addEventListener("click", () => { void l.crearPagina(l.carpetaContexto ?? l.espacio); });
    this.masCarpeta = h("button", { type: "button", clase: "sf-boton sfl-boton", "aria-label": "Carpeta nueva", title: teclasPara("Carpeta nueva  Ctrl+Shift+N"), "data-testid": "lateral-nueva-carpeta" });
    this.masCarpeta.append(svgNodo(svgIcono("carpetaMas", 18)));
    this.masCarpeta.addEventListener("click", () => { void l.crearCarpeta(l.espacio); });
    const cabeza = h("div", { clase: "sfl-cabeza" }, this.titulo, h("div", { clase: "sfl-botones" }, this.masCarpeta, this.masLienzo));

    this.buscador = h("input", { type: "search", placeholder: "Buscar…", "aria-label": "Buscar un lienzo por nombre", "data-testid": "lateral-buscador", autocomplete: "off", spellcheck: "false" });
    this.buscador.addEventListener("input", () => {
      l.ponerFiltro(this.buscador.value.toLowerCase());
      this.limpiar.hidden = !this.buscador.value;
    });
    this.limpiar = h("button", { type: "button", clase: "sf-boton sfl-limpiar", "aria-label": "Borrar la búsqueda", "data-testid": "lateral-buscador-limpiar" });
    this.limpiar.hidden = true;
    this.limpiar.addEventListener("click", () => { this.buscador.value = ""; this.limpiar.hidden = true; l.ponerFiltro(""); this.buscador.focus(); });
    const pozo = h("div", { clase: "sfl-buscador" }, h("span", { clase: "sfl-lupa", "data-lupa": "1" }), this.buscador, this.limpiar);

    this.lista = h("div", { clase: "sfl-lista", role: "tree", "aria-label": "Lienzos y carpetas", "data-testid": "lateral-lista" });
    this.panel.addEventListener("contextmenu", (ev) => ev.preventDefault());
    this.panel.addEventListener("wheel", (ev) => { if (ev.ctrlKey) ev.preventDefault(); }, { passive: false });

    this.agarre = h("div", { clase: "sfl-agarre", role: "separator", "aria-orientation": "vertical", "aria-label": "Ancho del panel", "data-testid": "lateral-agarre" });
    this.cablearAgarre();

    this.panel.append(cabeza, pozo, this.lista, h("div", { clase: "sfl-filo" }), this.agarre);
    this.capa.append(this.panel);
    this.observador = new ResizeObserver(() => this.ajustarNombres());
    this.observador.observe(this.lista);
    this.aplicarTema();
  }

  destruir(): void {
    this.observador.disconnect();
    this.capa.remove();
    this.modal.remove();
  }

  get filas(): readonly InfoFila[] { return this.filasActuales; }
  get enEdicion(): boolean { return this.editando; }

  aplicarTema(): void {
    aplicarTemaPanel(this.capa, this.l.lienzo.tema);
    aplicarTemaPanel(this.modal, this.l.lienzo.tema);
    const lupa = this.panel.querySelector("[data-lupa]");
    const t = temaDe(this.l.lienzo.tema);
    lupa?.replaceChildren(iconoBisel("lupa", t, undefined, 15));
    this.limpiar.replaceChildren(svgNodo(svgIcono("equis", 14)));
    this.pintar();
  }

  ponerAbierto(abierto: boolean): void {
    this.panel.hidden = !abierto;
    if (abierto) this.ajustarNombres();
  }

  enfocarBuscador(): void { this.buscador.focus(); }


  pintar(): void {
    if (this.editando) { this.pendiente = true; return; }
    this.pendiente = false;
    const l = this.l;
    const t = temaDe(l.lienzo.tema);
    this.titulo.textContent = l.espacio ? "‹ ESPACIOS" : "ESPACIOS";
    this.titulo.toggleAttribute("data-volver", !!l.espacio);
    this.titulo.setAttribute("aria-label", l.espacio ? "Volver a los espacios" : "Espacios");
    this.masLienzo.hidden = !l.espacio;
    const plan = planDe({
      paginas: l.paginas, carpetas: l.carpetas, espacio: l.espacio, expandidas: l.expandidas, filtro: l.filtro, orden: l.orden,
    });
    this.filasActuales = [];
    const nodos: HTMLElement[] = [];
    plan.forEach((f, i) => {
      const el = this.construir(f, t, i === 0);
      const info: InfoFila = { tipo: f.tipo, id: "id" in f ? f.id : null, fila: f, el, clave: el.dataset.clave ?? "" };
      this.filasActuales.push(info);
      nodos.push(el);
    });
    this.lista.replaceChildren(...nodos);
    this.lista.scrollTop = 0;
    this.ajustarNombres();
    for (const info of this.filasActuales) for (const ext of l.extensiones) ext.decorarFila?.(info.el, info);
    for (const ext of l.extensiones) ext.alReconstruir?.();
  }

  private construir(f: Fila, t: ReturnType<typeof temaDe>, primera: boolean): HTMLElement {
    switch (f.tipo) {
      case "espacio": return this.filaEspacio(f, t, primera);
      case "carpeta": return this.filaCarpeta(f, t, primera);
      case "pagina": return this.filaPagina(f, t, primera);
      case "rotulo": return this.rotulo(f);
      case "etiqueta": {
        const e = h("div", { clase: "sfl-fila sfl-fila--etiqueta", role: "none", "data-testid": "lateral-etiqueta" }, f.texto);
        e.style.paddingLeft = `${f.sangria}px`;
        return e;
      }
    }
  }

  private base(clase: string, tipo: string, id: string, nombre: string, primera: boolean, extra: Record<string, string | null> = {}): HTMLElement {
    const el = h("div", {
      clase: `sfl-fila ${clase}`, role: "treeitem", tabindex: primera ? "0" : "-1", "aria-label": nombre, title: nombre,
      "data-testid": `fila-${tipo}-${id}`, "data-tipo": tipo, "data-id": id, "data-clave": `${tipo}:${id}`, ...extra,
    });
    el.addEventListener("keydown", (ev) => this.alTeclaFila(ev, el));
    return el;
  }

  private botonMas(info: () => InfoFila | undefined, nombre: string): HTMLButtonElement {
    const b = h("button", { type: "button", clase: "sfl-mas", "aria-label": `Más acciones de ${nombre}`, "data-testid": "fila-mas", tabindex: "-1" });
    b.append(svgNodo(svgIcono("tresPuntos", 16)));
    b.addEventListener("pointerdown", (ev) => ev.stopPropagation());
    b.addEventListener("click", (ev) => {
      ev.stopPropagation();
      const i = info();
      const r = b.getBoundingClientRect();
      if (i) this.menuDe(i, r.left, r.bottom + 2);
    });
    return b;
  }

  private cablear(el: HTMLElement, fila: Fila): void {
    const info = () => this.filasActuales.find((i) => i.el === el);
    el.addEventListener("pointerdown", (ev) => {
      if (ev.button !== 0) return;
      if ((ev.target as HTMLElement).closest(".sfl-mas, .sfl-edicion")) return;
      const i = info();
      if (i) this.pulsar(i, ev);
    });
    el.addEventListener("contextmenu", (ev) => {
      ev.preventDefault();
      ev.stopPropagation();
      const i = info();
      if (i) this.menuDe(i, ev.clientX, ev.clientY);
    });
    if (fila.tipo === "pagina" || fila.tipo === "carpeta" || fila.tipo === "espacio") {
      const nombre = fila.nombre;
      el.append(this.botonMas(info, nombre));
    }
  }

  private filaPagina(f: Extract<Fila, { tipo: "pagina" }>, t: ReturnType<typeof temaDe>, primera: boolean): HTMLElement {
    const activa = f.id === this.l.activa;
    const el = this.base("sfl-fila--pagina", "pagina", f.id, f.nombre, primera, { "aria-selected": String(activa) });
    el.style.paddingLeft = `${f.sangria + 10}px`;
    const ico = h("span", { clase: "sfl-ico" }, iconoBisel("lienzo", t, activa ? t.oro : undefined, 17));
    ico.style.marginRight = "4px";
    el.append(ico, this.nombreEl(f.nombre));
    this.cablear(el, f);
    return el;
  }

  private filaCarpeta(f: Extract<Fila, { tipo: "carpeta" }>, t: ReturnType<typeof temaDe>, primera: boolean): HTMLElement {
    const el = this.base("sfl-fila--carpeta", "carpeta", f.id, f.nombre, primera, { "aria-expanded": String(f.abierta) });
    el.style.paddingLeft = `${f.sangria + 6}px`;
    const ch = h("span", { clase: "sfl-chevron" }, iconoBisel(f.abierta ? "chevronAbajo" : "chevronDerecha", t, undefined, 16));
    ch.style.marginRight = "2px";
    const ico = h("span", { clase: "sfl-ico" }, iconoBisel(f.abierta ? "carpetaAbierta" : "carpeta", t, undefined, 18));
    ico.style.marginRight = "4px";
    el.append(ch, ico, this.nombreEl(f.nombre));
    this.cablear(el, f);
    return el;
  }

  private filaEspacio(f: Extract<Fila, { tipo: "espacio" }>, t: ReturnType<typeof temaDe>, primera: boolean): HTMLElement {
    const el = this.base("sfl-fila--espacio", "espacio", f.id, f.nombre, primera);
    el.style.paddingLeft = "12px";
    const ico = h("span", { clase: "sfl-ico" }, iconoBisel("carpeta", t, undefined, 18));
    ico.style.marginRight = "8px";
    const cuenta = h("span", { clase: "sfl-cuenta", "aria-label": `${f.cuenta} ${f.cuenta === 1 ? "lienzo" : "lienzos"}`, "data-testid": "espacio-cuenta" }, String(f.cuenta));
    el.append(ico, this.nombreEl(f.nombre), cuenta);
    this.cablear(el, f);
    return el;
  }

  private rotulo(f: Extract<Fila, { tipo: "rotulo" }>): HTMLElement {
    const el = h("div", { clase: "sfl-fila sfl-fila--rotulo", role: "none", "data-testid": "lateral-rotulo", "data-tipo": "rotulo" },
      h("span", { clase: "sfl-rotulo" }, f.texto));
    if (f.destino) {
      el.dataset.destino = "raiz" in f.destino ? "raiz" : f.destino.carpeta;
      el.dataset.clave = `rotulo:${el.dataset.destino}`;
    }
    return el;
  }

  private nombreEl(nombre: string): HTMLElement {
    const n = h("span", { clase: "sfl-nombre", "aria-hidden": "true" }, nombre);
    n.dataset.completo = nombre;
    return n;
  }

  ajustarNombres(): void {
    if (this.panel.hidden) return;
    const nodos = [...this.lista.querySelectorAll<HTMLElement>(".sfl-nombre")];
    if (!nodos.length) return;
    const medidas = nodos.map((n) => ({ n, ancho: n.clientWidth, font: getComputedStyle(n).font }));
    const c = document.createElement("canvas").getContext("2d");
    if (!c) return;
    for (const { n, ancho, font } of medidas) {
      const completo = n.dataset.completo ?? "";
      c.font = font;
      let texto = completo;
      if (ancho > 0 && c.measureText(completo).width > ancho) {
        let lo = 3, hi = [...completo].length;
        while (lo < hi) {
          const mid = Math.ceil((lo + hi) / 2);
          if (c.measureText(recortarMedio(completo, mid)).width <= ancho) lo = mid; else hi = mid - 1;
        }
        texto = recortarMedio(completo, lo);
      }
      if (n.textContent !== texto) n.textContent = texto;
    }
  }


  private pulsar(info: InfoFila, ev: PointerEvent): void {
    const previa = this.ultimaPulsacion;
    const conTecla = ev.ctrlKey || ev.shiftKey || ev.altKey || ev.metaKey;
    const seguida = !!previa && !conTecla && ev.timeStamp - previa.t <= DOBLE_CLIC_MS && Math.hypot(ev.clientX - previa.x, ev.clientY - previa.y) <= DOBLE_CLIC_PX;
    const n = seguida ? previa.n + 1 : 1;
    this.ultimaPulsacion = conTecla ? null : { clave: info.clave, t: ev.timeStamp, x: ev.clientX, y: ev.clientY, n };
    if (n >= 2) {
      if (n === 2 && previa?.clave === info.clave) { ev.preventDefault(); this.ultimaPulsacion = null; this.renombrar(info); }
      return;
    }
    if (ev.defaultPrevented) return;
    this.activar(info, ev);
  }

  private activar(info: InfoFila, ev?: MouseEvent): void {
    const l = this.l;
    if (info.tipo === "pagina" && info.id) {
      if (ev) for (const ext of l.extensiones) if (ext.alPulsarPagina?.(ev, info.id)) return;
      void l.elegirPagina(info.id);
    } else if (info.tipo === "carpeta" && info.id) l.alternarExpansion(info.id);
    else if (info.tipo === "espacio" && info.id) l.irAEspacio(info.id);
  }

  private alTeclaFila(ev: KeyboardEvent, el: HTMLElement): void {
    if ((ev.target as HTMLElement).closest(".sfl-edicion")) return;
    const info = this.filasActuales.find((i) => i.el === el);
    if (!info) return;
    if (ev.key === "Enter" && !ev.ctrlKey && !ev.altKey) { ev.preventDefault(); ev.stopPropagation(); this.activar(info); }
    else if (ev.key === "F2") { ev.preventDefault(); ev.stopPropagation(); this.renombrar(info); }
    else if (ev.key === "ArrowDown" || ev.key === "ArrowUp") {
      const filas = this.filasActuales.filter((i) => i.el.getAttribute("role") === "treeitem");
      const k = filas.indexOf(info) + (ev.key === "ArrowDown" ? 1 : -1);
      if (filas[k]) { ev.preventDefault(); ev.stopPropagation(); filas[k].el.focus(); }
    }
  }

  renombrar(info: InfoFila): void {
    if (this.editando || !info.id) return;
    const fila = this.lista.querySelector<HTMLElement>(`[data-clave="${CSS.escape(info.clave)}"]`);
    const nombreEl = fila?.querySelector<HTMLElement>(".sfl-nombre");
    if (!fila || !nombreEl) return;
    const actual = nombreEl.dataset.completo ?? "";
    const campo = h("input", { type: "text", clase: "sfl-edicion", "aria-label": "Nuevo nombre", "data-testid": "lateral-edicion", spellcheck: "false", autocomplete: "off" });
    campo.value = actual;
    nombreEl.hidden = true;
    nombreEl.after(campo);
    this.editando = true;
    let listo = false;
    const terminar = (valor: string | null) => {
      if (listo) return;
      listo = true;
      campo.remove();
      nombreEl.hidden = false;
      this.editando = false;
      const nuevo = valor?.trim();
      if (nuevo && nuevo !== actual) this.l.renombrar(info, nuevo);
      else if (this.pendiente) this.pintar();
    };
    campo.addEventListener("keydown", (ev) => {
      ev.stopPropagation();
      if (ev.key === "Enter") { ev.preventDefault(); terminar(campo.value); }
      else if (ev.key === "Escape") { ev.preventDefault(); terminar(null); }
    });
    campo.addEventListener("blur", () => terminar(campo.value));
    campo.addEventListener("pointerdown", (ev) => ev.stopPropagation());
    campo.focus();
    campo.select();
  }

  terminarEdicion(): void {
    const campo = this.lista.querySelector<HTMLInputElement>(".sfl-edicion");
    campo?.blur();
  }

  menuDe(info: InfoFila, x: number, y: number): void {
    const l = this.l;
    const id = info.id;
    if (!id) return;
    let items: ItemMenu[] = [];
    const renombrar: ItemMenu = { id: "renombrar", texto: "Renombrar  ·  doble clic", accion: () => this.renombrar(info) };
    if (info.tipo === "espacio") {
      items = [
        { id: "entrar", texto: "Entrar", accion: () => l.irAEspacio(id) },
        { id: "lienzo-aqui", texto: "Lienzo nuevo aquí", accion: () => { void l.crearPagina(id); } },
        { id: "carpeta-dentro", texto: "Carpeta dentro", accion: () => { void l.crearCarpeta(id); } },
        renombrar,
        { id: "borrar-espacio", texto: "Borrar espacio…", peligro: true, accion: () => { void l.borrarCarpeta(id); } },
      ];
    } else if (info.tipo === "carpeta") {
      const c = l.carpetas.find((k) => k.id === id);
      items = [{ id: "lienzo-aqui", texto: "Lienzo nuevo aquí", accion: () => { void l.crearPagina(id); } }];
      if (c && !c.madre) items.push({ id: "carpeta-dentro", texto: "Carpeta dentro", accion: () => { void l.crearCarpeta(id); } });
      else if (!l.espacio) items.push({ id: "sacar", texto: "Sacar de la carpeta", accion: () => { void l.anidarCarpeta(id, null); } });
      items.push(renombrar, { id: "borrar-carpeta", texto: "Borrar carpeta…", peligro: true, accion: () => { void l.borrarCarpeta(id); } });
    } else if (info.tipo === "pagina") {
      const p = l.paginas.find((k) => k.id === id);
      items = [renombrar, { id: "mover", texto: "Mover a…", accion: () => { void l.elegirDestinoYMover(id); } }];
      if (p?.carpeta) items.push({ id: "sacar", texto: "Sacar de la carpeta", accion: () => { void l.moverPagina(id, null); } });
      items.push({ id: "borrar", texto: "Borrar…", peligro: true, accion: () => { void l.borrarPagina(id); } });
    }
    for (const ext of l.extensiones) items = ext.itemsMenu?.(info, items) ?? items;
    if (items.length) abrirMenu(this.modal, x, y, items);
  }


  private cablearAgarre(): void {
    const g = this.agarre;
    g.addEventListener("pointerdown", (ev) => {
      if (ev.button !== 0) return;
      ev.preventDefault();
      const id = ev.pointerId;
      try { g.setPointerCapture(id); } catch { }
      g.classList.add("sfl-arrastrando");
      const r = this.panel.getBoundingClientRect();
      const mover = (e: PointerEvent) => {
        if (e.pointerId !== id) return;
        if (e.buttons === 0) fin(e);
        else this.l.ponerAncho(clampAncho(e.clientX - r.left), false);
      };
      const fin = (e: PointerEvent) => {
        if (e.pointerId !== id) return;
        window.removeEventListener("pointermove", mover, true);
        window.removeEventListener("pointerup", fin, true);
        window.removeEventListener("pointercancel", fin, true);
        g.classList.remove("sfl-arrastrando");
        try { g.releasePointerCapture(id); } catch { }
        guardarAncho(this.l.ancho);
      };
      window.addEventListener("pointermove", mover, true);
      window.addEventListener("pointerup", fin, true);
      window.addEventListener("pointercancel", fin, true);
    });
  }
}
