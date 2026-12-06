import { MODOS, esMac, textoCombo, type App, type ModoVista } from "../app";
import { crearLogoMark } from "../lateral";
import { NOMBRE_APP } from "../marca";
import { alternarTema } from "../tema";
import { iconoChevron, iconoLateral, iconoLuna, iconoSol } from "./iconos";
import { partesDelTitulo, tituloDelModo } from "./titulo";
import type { Ventana } from "./ventana";

function el<K extends keyof HTMLElementTagNameMap>(tag: K, clase: string, testid?: string, hijos: (Node | string)[] = []): HTMLElementTagNameMap[K] {
  const e = document.createElement(tag);
  e.className = clase;
  if (testid) e.dataset.testid = testid;
  e.append(...hijos);
  return e;
}

function boton(clase: string, testid: string, ayuda: string, alPulsar: () => void, hijos: (Node | string)[] = []): HTMLButtonElement {
  const b = el("button", clase, testid, hijos);
  b.type = "button";
  b.title = ayuda;
  b.addEventListener("click", alPulsar);
  return b;
}

const ayudaLateral = () => `Mostrar/ocultar calendarios (${textoCombo("Ctrl+Shift+B")})`;
const ayudaTema = () => `Alternar tema (${textoCombo("Ctrl+Shift+T")})`;

export function ranuraEncabezado(app: App): HTMLElement {
  const el = app.region("encabezado").querySelector<HTMLElement>('[data-cromo="ranura-encabezado"]');
  if (!el) throw new Error('La ranura del encabezado no existe todavía. Qué hacer: llama activarCromo(app) antes que a tu feature y pide la ranura dentro de app.alMontar(...).');
  return el;
}

export function montarEncabezado(raiz: HTMLElement, app: App, ventana: Ventana): () => void {
  const estado = app.estado;
  raiz.classList.add("sfcal-cr");

  const zona = el("div", "sfcal-cr__zona");
  const logo = el("div", "sfcal-cr__logo", "cromo-logo", [crearLogoMark(22), el("span", "sfcal-cr__marca", "cromo-marca", [NOMBRE_APP])]);
  const izquierda = el("div", "sfcal-cr__izq", "cromo-izq", [
    el("div", "sfcal-cr__izq-fondo", undefined, [zona, logo]),
    el("div", "sfcal-cr__divisor"),
  ]);
  const sinLateral = el("div", "sfcal-cr__sin-lateral", "cromo-sin-lateral");

  const lateral = boton("sfcal-cr__icono", "cromo-lateral", ayudaLateral(), () => estado.toggleSidebar(), [iconoLateral()]);
  lateral.setAttribute("aria-label", "Mostrar/ocultar calendarios");
  const anterior = boton("sfcal-cr__icono", "cromo-anterior", "Anterior", () => estado.step(-1), [iconoChevron(true)]);
  anterior.setAttribute("aria-label", "Anterior");
  const siguiente = boton("sfcal-cr__icono", "cromo-siguiente", "Siguiente", () => estado.step(1), [iconoChevron(false)]);
  siguiente.setAttribute("aria-label", "Siguiente");
  const flechas = el("div", "sfcal-cr__flechas", undefined, [anterior, siguiente]);
  const hoy = boton("sfcal-cr__hoy", "cromo-hoy", "", () => estado.goToday(), ["Hoy"]);
  hoy.removeAttribute("title");
  const titulo = el("div", "sfcal-cr__titulo", "cromo-titulo");
  const relleno = el("div", "sfcal-cr__relleno", "cromo-relleno");

  const modos = el("div", "sfcal-cr__modos", "cromo-modos");
  const botonesModo = new Map<ModoVista, HTMLButtonElement>();
  for (const m of MODOS) {
    const b = el("button", "sfcal-cr__modo", "cromo-modo", [el("span", "sfcal-cr__modo-nombre", undefined, [m.titulo]), el("span", "sfcal-cr__chip", undefined, [m.tecla])]);
    b.type = "button";
    b.dataset.modo = m.id;
    b.addEventListener("click", () => estado.setMode(m.id));
    botonesModo.set(m.id, b);
    modos.append(b);
  }

  const tema = boton("sfcal-cr__tema", "cromo-tema", ayudaTema(), () => void alternarTema(app));
  tema.setAttribute("aria-label", "Alternar tema");
  const avatar = el("div", "sfcal-cr__avatar", "cromo-avatar");
  const ranura = el("div", "sfcal-cr__ranura", "cromo-ranura");
  ranura.dataset.cromo = "ranura-encabezado";

  const fila = el("div", "sfcal-cr__fila", undefined, [lateral, flechas, hoy, titulo, relleno, modos, ranura, tema, avatar]);
  const derecha = el("div", "sfcal-cr__der", undefined, [fila, el("div", "sfcal-cr__linea")]);
  raiz.replaceChildren(izquierda, sinLateral, derecha);

  const pintarTitulo = () => {
    const t = tituloDelModo(estado.mode, estado.focusDate, app.fechas);
    const p = partesDelTitulo(estado.mode, t);
    titulo.replaceChildren(el("span", "sfcal-cr__titulo-mes", "cromo-titulo-mes", [p.principal]));
    if (p.anio !== null) titulo.append(el("span", "sfcal-cr__titulo-anio", "cromo-titulo-anio", [p.anio]));
    titulo.dataset.texto = t;
  };
  const pintarModos = () => {
    for (const [id, b] of botonesModo) {
      if (id === estado.mode) b.dataset.activo = "";
      else delete b.dataset.activo;
      b.setAttribute("aria-pressed", String(id === estado.mode));
    }
  };
  const pintarLateral = () => {
    raiz.dataset.lateral = String(estado.sidebarVisible);
    lateral.dataset.oculta = estado.sidebarVisible ? "false" : "true";
  };
  const pintarTema = () => {
    const oscuro = app.preferencias.actual.dark;
    tema.replaceChildren(oscuro ? iconoSol() : iconoLuna());
    tema.dataset.icono = oscuro ? "sol" : "luna";
  };
  const pintarAvatar = () => {
    const correos = app.tienda.accounts.map((c) => c.email);
    avatar.textContent = correos.length ? Array.from(correos[0])[0]?.toUpperCase() ?? "•" : "•";
    avatar.title = correos.length ? correos.join(" + ") : "Sin cuentas";
  };
  pintarTitulo();
  pintarModos();
  pintarLateral();
  pintarTema();
  pintarAvatar();

  const quitar = [
    estado.suscribir((c) => {
      if (c.campos.has("mode")) pintarModos();
      if (c.campos.has("mode") || c.campos.has("focusDate")) pintarTitulo();
      if (c.campos.has("sidebarVisible")) pintarLateral();
    }),
    app.preferencias.suscribir((claves) => claves.has("dark") && pintarTema()),
    app.tienda.suscribir((campos) => campos.has("cuentas") && pintarAvatar()),
  ];

  const esHueco = (ev: MouseEvent) => ev.target instanceof Element && !ev.target.closest("button, .sfcal-cr__modos, .sfcal-cr__avatar");
  const alDobleClic = (ev: MouseEvent) => {
    if (esHueco(ev)) ventana.alternarMaximizada();
  };
  raiz.addEventListener("dblclick", alDobleClic);

  const alPulsar = (ev: PointerEvent) => {
    if (ev.button === 0 && ev.detail === 1 && esHueco(ev)) ventana.arrastrar?.();
  };
  if (esMac()) raiz.addEventListener("pointerdown", alPulsar);

  return () => {
    quitar.forEach((f) => f());
    raiz.removeEventListener("dblclick", alDobleClic);
    raiz.removeEventListener("pointerdown", alPulsar);
    raiz.classList.remove("sfcal-cr");
    delete raiz.dataset.lateral;
    raiz.replaceChildren();
  };
}
