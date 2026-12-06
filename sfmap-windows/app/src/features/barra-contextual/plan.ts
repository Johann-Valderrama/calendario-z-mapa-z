import { el, type Elemento } from "../modelo";
import { contornoDe, parsearColor, rellenoDe, rolDe, type Tema } from "../tema";
import { nombreRol, FAMILIAS, GROSORES_TINTA } from "./paletas";
import { bloqueadosDe, seOfrece } from "../acomodar";
import * as L from "./lectura";

export type Icono =
  | string
  | { base: string; color: string }
  | { rol: string | null }
  | { tinte: string }
  | { color: string; marcada: boolean };

export interface PiezaBoton {
  k: "boton";
  id: string;
  etiqueta: string;
  globo: string;
  tecla?: string;
  icono?: Icono;
  texto?: string;
  activo?: boolean;
  ancho?: number;
  panel?: boolean;
  informativo?: boolean;
  acento?: boolean;
}
export type Pieza =
  | PiezaBoton
  | { k: "sep" }
  | { k: "texto"; texto: string }
  | { k: "tamano"; valor: number | null }
  | { k: "campo"; id: string; etiqueta: string; marcador: string; valor: string };

const sinAlfa = (c: string) => {
  const p = parsearColor(c);
  const h = (v: number) => Math.round(v).toString(16).padStart(2, "0");
  return p ? `#${h(p.r)}${h(p.g)}${h(p.b)}` : "#000000";
};

export const nombreFamilia = (id: string | undefined) => FAMILIAS.find((f) => f.id === id)?.nombre;

export function planDe(sel: readonly Elemento[], t: Tema): Pieza[] {
  const out: Pieza[] = [];
  if (sel.length === 0) return out;
  const sep = (): Pieza => ({ k: "sep" });
  const figs = L.figuras(sel), secs = L.secciones(sel), traz = L.conTrazo(sel), letras = L.conLetras(sel);
  const est = L.estiloComun(sel);
  const texto = L.conTexto(sel);

  if (sel.length > 1) { out.push({ k: "texto", texto: `${sel.length} elementos` }, sep()); }
  if (sel.some(L.fijado)) {
    out.push({
      k: "boton", id: "chincheta", etiqueta: "Fijado: lo tocó tu mano", globo: "Lo tocó tu mano: el compilador ya no lo manda",
      icono: "chincheta", informativo: true,
    });
  }

  if (figs.length) {
    const actual = L.comun(figs, el.figura);
    out.push({
      k: "boton", id: "forma", etiqueta: "Cambiar la forma", globo: "Cambiar la forma", icono: actual ? `figura:${actual}` : "figuras",
      ancho: 44, panel: true,
    });
    const rol = L.comun(figs, el.rol);
    out.push({
      k: "boton", id: "rol", etiqueta: `Rol: ${rol ? nombreRol(rol) : "Varios"}`, globo: "Rol: decide su color en cualquier tema",
      icono: { rol: rol ?? null }, texto: rol ? nombreRol(rol) : "Varios", panel: true,
    });
  }

  if (texto) {
    if (figs.length || secs.length) out.push(sep());
    const fam = nombreFamilia(est.familia);
    out.push({
      k: "boton", id: "familia", etiqueta: `Tipografía: ${fam ?? "Varias"}`, globo: "Tipografía", texto: fam ?? "Varias", panel: true,
    });
    out.push({ k: "tamano", valor: est.tamano !== undefined ? Math.round(est.tamano) : null });
    const negrita = (est.peso ?? 400) >= 600;
    out.push({ k: "boton", id: "negrita", etiqueta: "Negrita", globo: "Negrita", tecla: "Ctrl+B", icono: "negrita", activo: negrita });
    out.push({
      k: "boton", id: "alinear", etiqueta: "Alineación", globo: "Alineación", icono: `alinear:${est.alineacion ?? "center"}`, panel: true,
    });
    const base = letras.length ? letras : sel;
    const colorT = L.comun(base, L.colorTexto);
    out.push({
      k: "boton", id: "color-texto", etiqueta: "Color del texto", globo: "Color del texto",
      icono: { base: "colorTexto", color: colorT ?? t.cuerpoTexto }, panel: true,
    });
    const resalt = L.comun(base, L.resaltado);
    out.push({
      k: "boton", id: "resaltar", etiqueta: "Resaltar", globo: "Resaltar",
      icono: { base: "resaltar", color: resalt ?? sinAlfa(t.pieTexto) }, panel: true,
    });
  }

  if (traz.length) {
    out.push(sep());
    const contorno = L.comun(traz, L.contorno);
    const efectivo = figs.length ? contornoDe(figs[0], t).color : t.cuerpoTexto;
    out.push({
      k: "boton", id: "contorno", etiqueta: "Contorno", globo: "Contorno",
      icono: { base: "contornoIcono", color: contorno ?? sinAlfa(efectivo) }, panel: true,
    });
    if (figs.length) {
      const relleno = L.comun(figs, L.relleno);
      out.push({
        k: "boton", id: "relleno", etiqueta: "Relleno", globo: "Relleno",
        icono: { base: "rellenoIcono", color: relleno ?? sinAlfa(rellenoDe(figs[0], t)) }, panel: true,
      });
    }
  }

  if (secs.length) {
    out.push(sep());
    out.push({
      k: "boton", id: "tinte", etiqueta: "Tinte de la sección", globo: "Tinte de la sección", icono: { tinte: L.tinte(secs[0]) },
      ancho: 44, panel: true,
    });
  }

  if (sel.every((e) => el.tipo(e) === "ink")) {
    out.push(sep());
    const actual = L.comun(sel, el.colorTinta);
    out.push({
      k: "boton", id: "color-tinta", etiqueta: "Color de la tinta", globo: "Color de la tinta",
      icono: { color: actual ?? sinAlfa(t.tinta), marcada: actual !== undefined }, panel: true,
    });
    out.push(sep());
    const g = L.comun(sel, L.grosorTinta);
    for (const s of GROSORES_TINTA) {
      out.push({ k: "boton", id: `grosor-${s}`, etiqueta: `Grosor ${s}`, globo: `Grosor ${s}`, icono: `grosor:${s}`, activo: g === s });
    }
  }

  if (sel.length === 1 && el.tipo(sel[0]) === "connector") {
    const c = sel[0];
    out.push(sep());
    out.push({ k: "boton", id: "ruta", etiqueta: "Ruta", globo: "Ruta", icono: `ruta:${L.ruteo(c)}`, ancho: 40, panel: true });
    out.push({ k: "boton", id: "clase", etiqueta: "Clase de relación", globo: "Clase de relación", icono: `clase:${L.claseArista(c)}`, ancho: 40, panel: true });
    out.push({ k: "boton", id: "punta-ini", etiqueta: "Punta de inicio", globo: "Punta de inicio", icono: `punta:${L.puntaInicio(c)}:inv`, ancho: 40, panel: true });
    out.push({ k: "boton", id: "punta-fin", etiqueta: "Punta de fin", globo: "Punta de fin", icono: `punta:${L.puntaFin(c)}`, ancho: 40, panel: true });
    const fijo = L.anclajeFijo(c);
    out.push({
      k: "boton", id: "anclaje", etiqueta: fijo ? "Anclaje fijo" : "Anclaje libre", icono: "chincheta", activo: fijo,
      globo: fijo
        ? "Anclaje fijo: la flecha se queda por donde la conectaste. Clic para soltarla."
        : "Anclaje libre: el lado se recalcula al mover. Clic para fijarlo donde está.",
    });
    out.push({ k: "campo", id: "etiqueta", etiqueta: "Etiqueta del conector", marcador: "etiqueta…", valor: L.etiquetaConector(c) ?? "" });
  }

  out.push(sep());
  const enlace = L.comun(sel, L.enlace);
  out.push({
    k: "boton", id: "enlace", etiqueta: enlace ? "Enlace" : "Insertar enlace", globo: enlace ? `Enlace: ${enlace}` : "Insertar enlace",
    icono: "enlace", activo: enlace !== undefined, panel: true,
  });
  const bloqueado = sel.some(el.bloqueado);
  out.push({
    k: "boton", id: "candado", etiqueta: bloqueado ? "Desbloquear" : "Bloquear", globo: bloqueado ? "Desbloquear" : "Bloquear",
    tecla: "Ctrl+Shift+L", icono: bloqueado ? "candado" : "candadoAbierto", activo: bloqueado,
  });
  if (seOfrece(sel)) {
    const nb = bloqueadosDe(sel);
    const aviso = nb > 0 ? `  ·  ${nb} bloqueada${nb > 1 ? "s" : ""} no se mover${nb > 1 ? "án" : "á"}` : "";
    out.push({
      k: "boton", id: "acomodar", etiqueta: "Acomodar", globo: `Acomodar: colocar estas figuras siguiendo sus flechas${aviso}`,
      icono: "destello", acento: true,
    });
  }
  out.push({ k: "boton", id: "mas", etiqueta: "Más", globo: "Más", icono: "tresPuntos", panel: true });
  return out;
}

export const idsDe = (plan: readonly Pieza[]) =>
  plan.flatMap((p) => (p.k === "boton" || p.k === "campo" ? [p.id] : p.k === "tamano" ? ["tamano"] : []));
