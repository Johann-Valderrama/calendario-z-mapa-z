import {
  caja, puntosDe, union, type Atajo, type Captura, type EventoPuntero, type Gesto, type Herramienta, type Lienzo,
  type Punto, type Rect,
} from "../lienzo";
import { el, type Elemento } from "../modelo";
import { anclaje, obstaculoDe, reruteaTodo, rerutear } from "../ruteo-conector";
import {
  GIRO, aceptaPuertos, cajaDeManijas, cercaDe, extremoEn, limpiarSuperposiciones, manijaEn, ponerConexion,
  ponerExtremoAgarrado, ponerFantasma, ponerGuias, ponerMarquesina, ponerObjetivo, ponerPuertos, puertoEn,
  seleccionSoloTexto,
} from "../superposiciones";
import {
  ajustarAngulo, anguloHacia, cajaFantasma, cajaProporcional, candidatoConexion, cursorDeManija, dentroDeMarco,
  expandirSeleccion, imantar, normalizarRect, redimensionar,
} from "./geometria";
import { ganchosDe, ligaAlClic, pedirEdicion, remaquetar } from "./ganchos";
import { conectar, duplicar, empujar, esFlecha, insertarCodo, moverVolatil, ponerCodos, reenganchar } from "./operaciones";


export const PRIORIDAD_MANIJAS = 7000;
export const PRIORIDAD_CONECTOR = 5000;
export const HERRAMIENTAS_PUNTERO: readonly string[] = ["seleccionar", "image"];
const esPuntero = (l: Lienzo) => HERRAMIENTAS_PUNTERO.includes(l.herramienta);

export const DOBLE_CLIC_S = 0.35;
const ARRASTRE_CONEXION_PX = 6;
const QUIETO_ENLACE_PX = 4;

export const CURSOR_GIRO = `url("data:image/svg+xml,${encodeURIComponent(
  '<svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24"><path d="M18.5 12a6.5 6.5 0 1 1-2-4.7" fill="none" stroke="white" stroke-width="4"/><path d="M18.5 12a6.5 6.5 0 1 1-2-4.7" fill="none" stroke="black" stroke-width="2"/><path d="M14 4h5v5z" fill="black" stroke="white" stroke-width="1"/></svg>',
)}") 12 12, crosshair`;


interface Estado {
  hover: { id: string; puerto: string | null } | null;
  ultimoClic: { id: string; cuando: number } | null;
}
const estados = new WeakMap<Lienzo, Estado>();
export function estadoDe(l: Lienzo): Estado {
  let s = estados.get(l);
  if (!s) estados.set(l, (s = { hover: null, ultimoClic: null }));
  return s;
}

const seleccionados = (l: Lienzo): Elemento[] =>
  l.seleccion.lista.map((id) => l.porId(id)).filter((e): e is Elemento => e !== undefined);

function unionCajas(sel: readonly Elemento[]): Rect | null {
  let r: Rect | null = null;
  for (const e of sel) r = r ? union(r, caja(e)) : caja(e);
  return r;
}


export function hoverEn(l: Lienzo, w: Punto): { id: string; puerto: string | null } | null {
  const z = l.camara.zoom;
  const els = [...l.elementos].map((e, i) => ({ e, i })).sort((a, b) => el.z(b.e) - el.z(a.e) || a.i - b.i);
  for (const { e } of els) {
    if (!aceptaPuertos(e) || !cercaDe(e, w, z)) continue;
    return { id: el.id(e), puerto: puertoEn(e, w, z) };
  }
  return null;
}

function pintarHover(l: Lienzo) {
  const h = estadoDe(l).hover;
  const visible = h && (l.herramienta === "seleccionar" || esFlecha(l.herramienta));
  ponerPuertos(l, visible ? { id: h.id, activo: h.puerto } : null);
}

function actualizarHover(l: Lienzo, w: Punto) {
  const s = estadoDe(l), n = hoverEn(l, w);
  if (n?.id !== s.hover?.id || n?.puerto !== s.hover?.puerto) s.hover = n;
  pintarHover(l);
}

export const hoverActual = (l: Lienzo) => estadoDe(l).hover;

export function apagarHover(l: Lienzo) {
  estadoDe(l).hover = null;
  ponerPuertos(l, null);
}


export function gestoManijas(): Gesto {
  return {
    id: "seleccion:manijas",
    prioridad: PRIORIDAD_MANIJAS,
    pulsar(ev, l) {
      if (ev.boton !== 0 || l.herramienta !== "seleccionar") return null;
      const sel = seleccionados(l), r = cajaDeManijas(sel);
      if (!r) return null;
      const h = manijaEn(r, ev.mundo, l.camara.zoom, seleccionSoloTexto(sel));
      if (!h) return null;
      l.abrirGesto();
      return h === GIRO ? capturaGirar(l) : capturaRedimensionar(l, h, ev.mundo, r, sel);
    },
    sobrevolar(ev, l) {
      actualizarHover(l, ev.mundo);
      if (l.herramienta !== "seleccionar") return null;
      const sel = seleccionados(l), r = cajaDeManijas(sel);
      const h = r ? manijaEn(r, ev.mundo, l.camara.zoom, seleccionSoloTexto(sel)) : null;
      if (!h) return null;
      return h === GIRO ? CURSOR_GIRO : cursorDeManija(h);
    },
    salir(l) { apagarHover(l); },
  };
}

function capturaGirar(l: Lienzo): Captura {
  return {
    cursor: CURSOR_GIRO,
    mover(m) {
      const sel = seleccionados(l), r = unionCajas(sel);
      if (!r) return;
      const ang = ajustarAngulo(anguloHacia({ x: r.x + r.width / 2, y: r.y + r.height / 2 }, m.mundo), m.mods.shift);
      const ids = l.seleccion.conjunto;
      l.volatil((els) => els.map((e) => (ids.has(el.id(e)) && !el.bloqueado(e) ? el.ponerGiro(e, ang) : e)));
    },
    soltar() { l.cerrarGesto("girar"); },
  };
}

function capturaRedimensionar(l: Lienzo, h: string, inicio: Punto, vieja: Rect, sel: readonly Elemento[]): Captura {
  const previas = new Map<string, Rect>();
  for (const e of sel) if (el.tipo(e) !== "connector" && !el.bloqueado(e)) previas.set(el.id(e), caja(e));
  const esquina = ["nw", "ne", "se", "sw"].includes(h);
  return {
    cursor: cursorDeManija(h),
    mover(m) {
      const d = { x: m.mundo.x - inicio.x, y: m.mundo.y - inicio.y };
      const nueva = redimensionar(vieja, h, d, esquina !== m.mods.shift);
      l.volatil((els) => {
        const out = els.map((e) => {
          const antes = previas.get(el.id(e));
          if (!antes || el.bloqueado(e)) return e;
          return remaquetar(l, el.ponerCaja(e, cajaProporcional(antes, vieja, nueva)));
        });
        return rerutear(out, l.seleccion.conjunto);
      });
    },
    soltar() {
      l.volatil((els) => reruteaTodo(els));
      l.cerrarGesto("redimensionar");
    },
  };
}


export function gestoConector(): Gesto {
  return {
    id: "seleccion:conector",
    prioridad: PRIORIDAD_CONECTOR,
    pulsar(ev, l) {
      if (ev.boton !== 0 || !esPuntero(l)) return null;
      const w = ev.mundo, z = l.camara.zoom;
      for (const conn of seleccionados(l)) {
        if (el.tipo(conn) !== "connector" || el.bloqueado(conn)) continue;
        const cual = extremoEn(conn, w, z);
        if (cual) { l.abrirGesto(); return capturaExtremo(l, el.id(conn), cual, w); }
      }
      const h = hoverEn(l, w);
      estadoDe(l).hover = h;
      if (h?.puerto && l.porId(h.id)) return capturaConectar(l, h.id, h.puerto, w, undefined);
      const e = l.elementoEn(w);
      if (e && el.tipo(e) === "connector" && l.seleccion.tiene(el.id(e))) {
        l.abrirGesto();
        return capturaDoblar(l, el.id(e), insertarCodo(l, e, w));
      }
      return null;
    },
    sobrevolar(_ev, l) {
      return l.herramienta === "seleccionar" && estadoDe(l).hover?.puerto ? "crosshair" : null;
    },
  };
}

function capturaExtremo(l: Lienzo, id: string, cual: "desde" | "hasta", w0: Punto): Captura {
  const vista = (w: Punto) => {
    const conn = l.porId(id);
    if (!conn) return;
    const fijo = (cual === "desde" ? el.hastaId(conn) : el.desdeId(conn)) ?? "";
    const obj = candidatoConexion(l.elementos, w, l.camara.zoom, fijo);
    const pts = puntosDe(conn.points);
    const otro = cual === "desde" ? pts[pts.length - 1] : pts[0];
    ponerObjetivo(l, obj ? el.id(obj) : null);
    ponerConexion(l, otro ? { desde: otro, hasta: w, sobre: obj !== null } : null);
  };
  ponerExtremoAgarrado(l, { conector: id, cual });
  vista(w0);
  const limpiar = () => { ponerExtremoAgarrado(l, null); ponerObjetivo(l, null); ponerConexion(l, null); };
  return {
    cursor: "crosshair",
    mover(m) { vista(m.mundo); },
    soltar(m) {
      limpiar();
      try { reenganchar(l, id, cual, m.mundo); } finally { l.cerrarGesto("reenganchar"); }
    },
    cancelar: limpiar,
  };
}

export function capturaConectar(l: Lienzo, desde: string, puerto: string | null, inicio: Punto, routing: string | undefined): Captura {
  let movio = false;
  const vista = (w: Punto) => {
    const origen = l.porId(desde);
    if (!origen) return;
    const salida = anclaje(obstaculoDe(origen), w, 0, puerto);
    const obj = candidatoConexion(l.elementos, w, l.camara.zoom, desde);
    ponerObjetivo(l, obj ? el.id(obj) : null);
    ponerConexion(l, { desde: salida, hasta: w, sobre: obj !== null });
    ponerFantasma(l, obj ? null : { figura: "rect", rect: cajaFantasma(caja(origen), w) });
  };
  vista(inicio);
  const limpiar = () => { ponerObjetivo(l, null); ponerConexion(l, null); ponerFantasma(l, null); };
  return {
    cursor: "crosshair",
    mover(m) {
      movio ||= Math.hypot(m.mundo.x - inicio.x, m.mundo.y - inicio.y) > ARRASTRE_CONEXION_PX / l.camara.zoom;
      vista(m.mundo);
    },
    soltar(m) {
      limpiar();
      conectar(l, { desde, puerto, desdePunto: inicio, en: m.mundo, arrastre: movio, routing });
    },
    cancelar: limpiar,
  };
}

function capturaDoblar(l: Lienzo, id: string, indice: number): Captura {
  return {
    mover(m) {
      const conn = l.porId(id);
      if (!conn) return;
      const codos = puntosDe(conn.waypoints);
      if (indice >= codos.length) return;
      codos[indice] = m.mundo;
      ponerCodos(l, id, codos, true);
    },
    soltar() { l.cerrarGesto("doblar"); },
  };
}


export function pulsarSeleccion(ev: EventoPuntero, l: Lienzo): Captura | null {
  if (ev.boton !== 0) return null;
  const w = ev.mundo, m = ev.mods;
  const e = l.elementoEn(w);
  if (!e) {
    if (!m.shift) l.seleccion.limpiar();
    return capturaMarco(l, w);
  }
  const id = el.id(e);
  const s = estadoDe(l), ahora = ev.tiempo / 1000;
  const segundo = s.ultimoClic !== null && s.ultimoClic.id === id && ahora - s.ultimoClic.cuando < DOBLE_CLIC_S;
  s.ultimoClic = { id, cuando: ahora };
  const liga = ligaAlClic(l, e);
  const enlace = liga && !segundo && !m.shift && !m.alt && l.seleccion.tamano <= 1 ? { id, liga } : null;
  const grupo = expandirSeleccion(l.elementos, [id]);
  if (m.shift) {
    const nueva = new Set(l.seleccion.conjunto);
    for (const g of grupo) { if (nueva.has(g)) nueva.delete(g); else nueva.add(g); }
    l.seleccion.poner(nueva);
  } else if (!l.seleccion.tiene(id)) {
    l.seleccion.poner(grupo);
  }
  if (m.alt) duplicar(l, l.seleccion.lista, { x: 0, y: 0 });
  l.abrirGesto();
  return capturaArrastre(l, w, enlace, segundo && !m.alt, id);
}

function capturaArrastre(l: Lienzo, inicio: Punto, enlace: { id: string; liga: string } | null, activa: boolean, tocado: string): Captura {
  let ultimo = inicio, movio = false;
  return {
    mover(ev) {
      const w = ev.mundo, z = l.camara.zoom;
      if (enlace && !movio && Math.hypot(w.x - inicio.x, w.y - inicio.y) * z < QUIETO_ENLACE_PX) return;
      let dx = w.x - ultimo.x, dy = w.y - ultimo.y;
      if (dx === 0 && dy === 0) return;
      const r = unionCajas(seleccionados(l));
      if (r && l.herramienta === "seleccionar") {
        const iman = imantar({ ...r, x: r.x + dx, y: r.y + dy }, l.elementos, z, l.seleccion.conjunto);
        dx += iman.dx; dy += iman.dy;
        ponerGuias(l, iman.guias);
      }
      moverVolatil(l, l.seleccion.conjunto, dx, dy, true);
      ultimo = { x: ultimo.x + dx, y: ultimo.y + dy };
      movio = true;
    },
    soltar(ev) {
      ponerGuias(l, []);
      if (movio) {
        l.volatil((els) => reruteaTodo(els));
        l.cerrarGesto("mover");
        return;
      }
      l.cerrarGesto("mover");
      const g = ganchosDe(l);
      if (enlace && g.permiteEnlace?.(enlace.liga) && l.elementoEn(ev.mundo) && el.id(l.elementoEn(ev.mundo) as Elemento) === enlace.id
        && !ev.mods.shift && !ev.mods.alt) {
        g.abrirEnlace?.(l, enlace.liga);
        return;
      }
      if (!activa) return;
      const id = l.seleccion.tiene(tocado) ? tocado : l.seleccion.lista[0];
      const e = id !== undefined ? l.porId(id) : undefined;
      if (e && !ligaAlClic(l, e)) pedirEdicion(l, el.id(e));
    },
    cancelar() { ponerGuias(l, []); },
  };
}

function capturaMarco(l: Lienzo, a: Punto): Captura {
  let b = a;
  ponerMarquesina(l, normalizarRect(a, b));
  return {
    mover(ev) { b = ev.mundo; ponerMarquesina(l, normalizarRect(a, b)); },
    soltar(ev) {
      ponerMarquesina(l, null);
      const r = normalizarRect(a, b);
      if (!(r.width > 4 || r.height > 4)) return;
      const dentro = dentroDeMarco(l.elementos, r);
      const base = ev.mods.shift ? [...l.seleccion.conjunto, ...dentro] : dentro;
      l.seleccion.poner(expandirSeleccion(l.elementos, base));
    },
    cancelar() { ponerMarquesina(l, null); },
  };
}

export function herramientaSeleccionar(): Herramienta {
  return {
    id: "seleccionar", nombre: "Seleccionar", tecla: "v", grupo: "puntero", orden: 0, cursor: "default",
    conservaSeleccion: true,
    pulsar: pulsarSeleccion,
    sobrevolar(ev, l) {
      const e = l.elementoEn(ev.mundo);
      return e && ligaAlClic(l, e) ? "pointer" : null;
    },
  };
}


const FLECHAS_TECLA: Record<string, Punto> = {
  ArrowLeft: { x: -1, y: 0 }, ArrowRight: { x: 1, y: 0 }, ArrowUp: { x: 0, y: -1 }, ArrowDown: { x: 0, y: 1 },
};

export function atajosSeleccion(): Atajo[] {
  const combos = Object.keys(FLECHAS_TECLA).flatMap((k) => [k, `Shift+${k}`, `Ctrl+${k}`, `Ctrl+Shift+${k}`]);
  return [
    {
      id: "seleccion:flechas", combo: combos, prioridad: 400,
      cuando: (l) => !l.seleccion.vacia,
      accion(ev, l) {
        const d = FLECHAS_TECLA[ev.tecla];
        if (!d) return false;
        const paso = ev.mods.shift ? 10 : 1;
        empujar(l, d.x * paso, d.y * paso);
      },
    },
    {
      id: "seleccion:escape", combo: "Escape", prioridad: 400,
      accion(_ev, l) {
        if (l.hayGesto) { l.cerrarGesto("cancelar"); l.cancelarGesto(); }
        l.seleccion.limpiar();
        l.ponerHerramienta("seleccionar");
        limpiarSuperposiciones(l);
      },
    },
  ];
}
