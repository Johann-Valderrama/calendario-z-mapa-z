import { ahora, esMac, type App } from "../app";
import { cap } from "../fechas";
import { isObjetivo, type CalendarInfo } from "../modelo";
import { colorDeHex } from "../tema";
import { iconoChevron, iconoCirculoCheck, iconoDiana } from "./iconos";
import { ayudaSync, etiquetaSync } from "./insignia";
import "./lateral.css";
import { abrirConectarGoogle } from "../conectar-google";
import { CARPETA_DATOS, NOMBRE_APP, rutaDeDatos } from "../marca";
import { guardarTokenTodoist } from "../todoist";

const LETRAS = ["L", "M", "X", "J", "V", "S", "D"];
const ANIMACION_MINI = 0.12;

const el = <K extends keyof HTMLElementTagNameMap>(tag: K, clase: string, texto?: string): HTMLElementTagNameMap[K] => {
  const e = document.createElement(tag);
  if (clase) e.className = clase;
  if (texto !== undefined) e.textContent = texto;
  return e;
};
const boton = (clase: string): HTMLButtonElement => {
  const b = el("button", clase);
  b.type = "button";
  return b;
};
const dos = (n: number) => String(n).padStart(2, "0");

export function montarLateral(region: HTMLElement, app: App): () => void {
  const { fechas, tienda, estado, preferencias, ranuras } = app;
  region.classList.add("sfcal-lateral");
  const raiz = el("div", "sfcal-lat");
  const miniEl = el("div", "sfcal-lat__mini");
  const lista = el("div", "sfcal-lat__lista");
  const cuentasEl = el("div", "sfcal-lat__seccion");
  const todoistEl = el("div", "sfcal-lat__seccion");
  const tokenEl = el("div", "sfcal-lat__seccion");
  const insigniaEl = el("div", "sfcal-lat__insignia-caja");
  lista.append(cuentasEl, todoistEl, tokenEl);
  raiz.append(miniEl, lista, insigniaEl);
  region.append(raiz);

  const irA = (dia: Date) => estado.poner({ focusDate: dia }, ANIMACION_MINI);

  const pintarMini = () => {
    const foco = estado.focusDate;
    const hoy = ahora();
    const mes = fechas.componentes(foco).month;
    const tarjeta = el("div", "sfcal-mini");
    tarjeta.dataset.testid = "lateral-minimes";

    const cab = el("div", "sfcal-mini__cabecera");
    const titulo = el("span", "sfcal-mini__titulo", cap(fechas.monthYear(foco)));
    titulo.dataset.testid = "lateral-mini-titulo";
    const nav = (izq: boolean) => {
      const b = boton("sfcal-mini__nav");
      b.dataset.testid = izq ? "lateral-mini-anterior" : "lateral-mini-siguiente";
      b.setAttribute("aria-label", izq ? "Mes anterior" : "Mes siguiente");
      b.append(iconoChevron(izq));
      b.addEventListener("click", () => irA(fechas.addMonths(estado.focusDate, izq ? -1 : 1)));
      return b;
    };
    cab.append(titulo, nav(true), nav(false));

    const rejilla = el("div", "sfcal-mini__rejilla");
    for (const l of LETRAS) rejilla.append(el("span", "sfcal-mini__letra", l));
    for (const dia of fechas.monthGrid(foco)) {
      const p = fechas.componentes(dia);
      const b = boton("sfcal-mini__dia");
      b.dataset.testid = "lateral-mini-dia";
      b.dataset.dia = `${p.year}-${dos(p.month)}-${dos(p.day)}`;
      if (p.month !== mes) b.dataset.fueraDelMes = "";
      if (fechas.isSameDay(dia, hoy)) b.dataset.hoy = "";
      else if (fechas.isSameDay(dia, foco)) b.dataset.foco = "";
      b.textContent = fechas.dayNum(dia);
      b.addEventListener("click", () => irA(dia));
      rejilla.append(b);
    }
    tarjeta.append(cab, rejilla);
    miniEl.replaceChildren(tarjeta);
  };

  const filaCalendario = (cal: CalendarInfo) => {
    const oculto = tienda.hiddenCalendarIds.has(cal.id);
    const b = boton("sfcal-cal");
    b.dataset.testid = "lateral-calendario";
    b.dataset.calId = cal.id;
    if (oculto) b.dataset.oculto = "";
    b.setAttribute("aria-pressed", String(!oculto));
    const cuadro = el("span", "sfcal-cal__cuadro");
    cuadro.style.setProperty("--cal", colorDeHex(cal.bgColorHex));
    b.append(cuadro, el("span", "sfcal-cal__nombre", cal.summary));
    if (isObjetivo(cal)) {
      const d = el("span", "sfcal-cal__diana");
      d.title = "Alimenta la banda de hitos";
      d.append(iconoDiana());
      b.append(d);
    }
    b.addEventListener("click", () => tienda.toggleCalendar(cal.id));
    return b;
  };

  let rutaTokens: string | null = null;
  let vivo = true;
  const pintarCuentas = () => {
    const hijos: HTMLElement[] = [];
    for (const cuenta of tienda.accounts) {
      const cals = tienda.calendars.filter((c) => c.accountId === cuenta.id);
      if (!cals.length) continue;
      const enc = el("div", "sfcal-lat__cuenta", cuenta.email);
      enc.dataset.testid = "lateral-cuenta";
      hijos.push(enc, ...cals.map(filaCalendario));
    }
    if (!tienda.accounts.length && rutaTokens !== null) {
      const vacio = el("div", "sfcal-lat__sin-cuentas", `Sin cuentas.\nFalta ${rutaTokens}`);
      vacio.dataset.testid = "lateral-sin-cuentas";
      vacio.addEventListener("click", () => abrirConectarGoogle(app));
      hijos.push(vacio);
    }
    cuentasEl.replaceChildren(...hijos);
  };

  const pintarTodoist = () => {
    if (!tienda.todoistAvailable) return todoistEl.replaceChildren();
    const visible = preferencias.actual.todoistVisible;
    const enc = el("div", "sfcal-lat__todoist-cab");
    enc.append(el("span", "sfcal-lat__cuenta-texto", "todoist"));
    if (ranuras.errorTareas() != null) {
      const punto = el("span", "sfcal-lat__punto-error");
      punto.dataset.testid = "lateral-todoist-error";
      punto.title = "Todoist no respondió; mostrando lo último leído";
      enc.append(punto);
    }
    const fila = boton("sfcal-tareas");
    fila.dataset.testid = "lateral-tareas";
    if (!visible) fila.dataset.apagada = "";
    fila.setAttribute("aria-pressed", String(visible));
    const icono = el("span", "sfcal-tareas__icono");
    icono.append(iconoCirculoCheck());
    fila.append(icono, el("span", "sfcal-tareas__nombre", "Tareas"));
    const tareas = ranuras.tareasDelDia(ahora());
    const n = tareas.conHora.length + tareas.sinHora.length;
    if (visible && n > 0) {
      const capsula = el("span", "sfcal-tareas__hoy", `${n} hoy`);
      capsula.dataset.testid = "lateral-tareas-hoy";
      fila.append(capsula);
    }
    fila.addEventListener("click", () => void preferencias.cambiar({ todoistVisible: !preferencias.actual.todoistVisible }));
    todoistEl.replaceChildren(enc, fila);
  };

  let tokenAbierto = false;
  let tokenMensaje: { texto: string; error: boolean } | null = null;
  let guardando = false;

  const guardarToken = async (campo: HTMLInputElement) => {
    if (guardando) return;
    guardando = true;
    try {
      await guardarTokenTodoist(campo.value);
      campo.value = "";
      tokenAbierto = false;
      tokenMensaje = { texto: `Token guardado. Cierra ${NOMBRE_APP} con ${esMac() ? "⌘Q" : "Ctrl+Q"} y ábrelo otra vez para ver tus tareas.`, error: false };
    } catch (e) {
      tokenMensaje = { texto: e instanceof Error ? e.message : String(e), error: true };
    } finally {
      guardando = false;
    }
    pintarToken();
  };

  const pintarToken = () => {
    if (tienda.todoistAvailable) return tokenEl.replaceChildren();
    const caja = el("div", "sfcal-lat__token");
    const abrir = boton("sfcal-lat__token-abrir");
    abrir.dataset.testid = "lateral-token-abrir";
    abrir.setAttribute("aria-expanded", String(tokenAbierto));
    abrir.textContent = "Pegar mi token de Todoist";
    abrir.addEventListener("click", () => { tokenAbierto = !tokenAbierto; tokenMensaje = null; pintarToken(); });
    caja.append(abrir);
    if (tokenAbierto) {
      const campo = el("input", "sfcal-lat__token-campo");
      campo.type = "password";
      campo.autocomplete = "off";
      campo.spellcheck = false;
      campo.placeholder = "Pega aquí tu token";
      campo.setAttribute("aria-label", "Token de Todoist");
      campo.dataset.testid = "lateral-token-campo";
      campo.addEventListener("keydown", (ev) => { if (ev.key === "Enter") void guardarToken(campo); });
      const ok = boton("sfcal-lat__token-guardar");
      ok.dataset.testid = "lateral-token-guardar";
      ok.textContent = "Guardar";
      ok.addEventListener("click", () => void guardarToken(campo));
      caja.append(campo, ok);
      queueMicrotask(() => campo.focus());
    }
    if (tokenMensaje) {
      const m = el("div", "sfcal-lat__token-msg", tokenMensaje.texto);
      m.dataset.testid = "lateral-token-msg";
      m.dataset.error = String(tokenMensaje.error);
      m.setAttribute("role", "status");
      caja.append(m);
    }
    tokenEl.replaceChildren(caja);
  };

  const puntoSync = el("span", "sfcal-sync__punto");
  const textoSync = el("span", "sfcal-sync__texto");
  const insignia = el("div", "sfcal-sync");
  insignia.dataset.testid = "lateral-sync";
  insignia.append(puntoSync, textoSync);
  insigniaEl.append(insignia);
  const pintarInsignia = () => {
    const salud = tienda.health;
    insignia.dataset.estado = salud.estado;
    textoSync.textContent = etiquetaSync(salud, tienda.lastSyncAt, ahora());
    insignia.title = ayudaSync(salud);
  };

  pintarMini();
  void rutaDeDatos("token-*.json", `~/.${CARPETA_DATOS}`).then((r) => {
    rutaTokens = r;
    if (vivo) pintarCuentas();
  });
  pintarCuentas();
  pintarTodoist();
  pintarToken();
  pintarInsignia();

  const quitar = [
    estado.suscribir((c) => c.campos.has("focusDate") && pintarMini()),
    tienda.suscribir((campos) => {
      if (campos.has("calendars") || campos.has("hidden") || campos.has("cuentas")) pintarCuentas();
      if (campos.has("cuentas")) { pintarTodoist(); pintarToken(); }
      if (campos.has("health")) pintarInsignia();
    }),
    preferencias.suscribir((claves) => claves.has("todoistVisible") && pintarTodoist()),
    ranuras.suscribirTareas(pintarTodoist),
  ];
  const reloj = setInterval(pintarInsignia, 1000);
  return () => {
    clearInterval(reloj);
    vivo = false;
    quitar.forEach((f) => f());
    raiz.remove();
    region.classList.remove("sfcal-lateral");
  };
}
