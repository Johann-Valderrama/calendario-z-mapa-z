import { crear, el, num, type Elemento, type EstiloTexto, type Json, type JsonObjeto } from "../modelo";
import { huerfanos, ladoMasCercano, obstaculoDe, reruteaTodo } from "../ruteo-conector";
import { estiloAJson, estiloDe, partes, estilos, type Estilo } from "./lectura";
import type { MedidorBarra } from "./medidor";


export type Ids = ReadonlySet<string>;
const texto = (v: Json | undefined) => (typeof v === "string" ? v : undefined);
const PAD = crear.PAD;

const mapear = (els: readonly Elemento[], ids: Ids, f: (e: Elemento) => Elemento): Elemento[] =>
  els.map((e) => (ids.has(el.id(e)) ? f(e) : e));

export function aMedible(s: Estilo): EstiloTexto {
  const o: EstiloTexto = { family: s.familia, weight: s.peso, size: s.tamano };
  if (s.interlineado !== undefined) o.lineHeight = s.interlineado;
  if (s.espaciado !== undefined) o.letterSpacing = s.espaciado;
  if (s.cursiva) o.italic = true;
  if (s.subrayado) o.underline = true;
  if (s.tachado) o.strike = true;
  return o;
}


export interface Tipografia {
  familia?: string; peso?: number; cursiva?: boolean; subrayado?: boolean; tachado?: boolean;
  tamano?: number; interlineado?: number; espaciado?: number; alineacion?: string;
}

function parteLigada(e: Elemento, txt: string, estilo: Estilo, m: MedidorBarra): JsonObjeto {
  const inner = Math.max(20, el.ancho(e) - PAD * 2);
  const r = m.ajustar(txt, aMedible(estilo), { maxAncho: inner, maxAlto: Math.max(20, el.alto(e) - PAD * 2), minTamano: 11 });
  return {
    kind: "title", text: txt, lines: r.lineas,
    x: PAD, y: Math.max(PAD, (el.alto(e) - r.alto) / 2), width: inner, height: r.alto,
    style: estiloAJson({ ...estilo, tamano: r.tamano }),
  };
}

export function remaquetar(e: Elemento, m: MedidorBarra): Elemento {
  const tipo = el.tipo(e);
  if (tipo === "text") {
    const est = estiloDe(e.style);
    const r = m.cortar(el.textoLibre(e) ?? "", aMedible(est), Math.max(40, el.ancho(e)));
    return el.tocar(e, { lines: r.lineas, height: Math.ceil(r.alto) });
  }
  const ps = partes(e);
  if (tipo !== "shape" || ps.length === 0) return e;

  if (ps.length === 1 && (texto(ps[0].kind) ?? "title") === "title") {
    const est = estiloDe(ps[0].style);
    const nueva = parteLigada(e, texto(ps[0].text) ?? "", est, m);
    const tam = estiloDe(nueva.style).tamano;
    return el.tocar(e, { text: [{ ...nueva, style: estiloAJson({ ...est, tamano: tam }) }] });
  }

  const inner = Math.max(20, el.ancho(e) - PAD * 2);
  const out: JsonObjeto[] = [];
  let y = PAD;
  for (const p of ps.filter((q) => ["title", "item"].includes(texto(q.kind) ?? ""))) {
    const est = aMedible(estiloDe(p.style));
    const r = m.cortar(texto(p.text) ?? "", est, inner);
    out.push({ ...p, x: PAD, y, width: inner, height: Math.ceil(r.alto), lines: r.lineas });
    y += Math.ceil(r.alto) + (texto(p.kind) === "title" ? 8 : 4);
  }
  for (const p of ps.filter((q) => texto(q.kind) === "chip")) {
    const est = aMedible(estiloDe(p.style));
    const t = texto(p.text) ?? "";
    const w = Math.ceil(m.medir(t, est)) + 16;
    const h = Math.ceil(m.altoNatural(est)) + 4;
    out.push({ ...p, x: Math.max(PAD, el.ancho(e) - PAD - w), y: el.alto(e) - PAD - h, width: w, height: h, lines: [t] });
  }
  for (const p of ps.filter((q) => texto(q.kind) === "caption")) {
    const est = aMedible(estiloDe(p.style));
    const anchoPie = Math.max(220, el.ancho(e));
    const r = m.cortar(texto(p.text) ?? "", est, anchoPie);
    out.push({ ...p, x: 0, y: el.alto(e) + 10, width: anchoPie, height: Math.ceil(r.alto), lines: r.lineas });
  }
  return el.tocar(e, { text: out });
}

export function aplicarTipografia(e: Elemento, p: Tipografia, m: MedidorBarra): Elemento {
  const ests = estilos(e);
  if (ests.length === 0 && p.alineacion === undefined) return e;
  const mayor = ests.reduce((a, s) => Math.max(a, s.tamano), 0);
  const factor = p.tamano !== undefined && mayor > 0 ? p.tamano / mayor : 1;
  const aplicado = (s: Estilo): Estilo => {
    const o = { ...s };
    if (p.familia !== undefined) o.familia = p.familia;
    if (p.peso !== undefined) o.peso = p.peso;
    if (p.cursiva !== undefined) o.cursiva = p.cursiva;
    if (p.subrayado !== undefined) o.subrayado = p.subrayado;
    if (p.tachado !== undefined) o.tachado = p.tachado;
    if (p.interlineado !== undefined) o.interlineado = p.interlineado;
    if (p.espaciado !== undefined) o.espaciado = p.espaciado;
    if (factor !== 1) o.tamano = Math.max(6, Math.round(s.tamano * factor * 10) / 10);
    return o;
  };

  switch (el.tipo(e)) {
    case "text": {
      const parche: Record<string, Json | undefined> = { style: estiloAJson(aplicado(estiloDe(e.style))) };
      if (p.alineacion !== undefined) parche.align = p.alineacion;
      return remaquetar(el.tocar(e, parche), m);
    }
    case "table": case "code":
      return el.tocar(e, { style: estiloAJson(aplicado(estiloDe(e.style))) });
    case "shape": {
      const parche: Record<string, Json | undefined> = {};
      if (p.alineacion !== undefined) parche.textAlign = p.alineacion;
      const ps = partes(e);
      if (ps.length) parche.text = ps.map((q) => ({ ...q, style: estiloAJson(aplicado(estiloDe(q.style))) }));
      if (Object.keys(parche).length === 0) return e;
      return remaquetar(el.tocar(e, parche), m);
    }
    case "frame":
      return p.alineacion !== undefined ? el.tocar(e, { textAlign: p.alineacion }) : e;
    default:
      return e;
  }
}


export function ponerColor(els: readonly Elemento[], ids: Ids, campos: Record<string, string | null>): Elemento[] {
  return mapear(els, ids, (e) => (el.tipo(e) === "ink" ? e : el.ponerColor(e, campos)));
}

export function ponerTrazo(els: readonly Elemento[], ids: Ids, t: { style?: string; width?: number; radius?: number }): Elemento[] {
  return mapear(els, ids, (e) => el.ponerTrazo(e, t));
}

export function aplicarParche(
  els: readonly Elemento[], ids: Ids, parche: Record<string, Json | undefined>, solo: ((e: Elemento) => boolean) | undefined, m: MedidorBarra,
): Elemento[] {
  let out = mapear(els, ids, (e) => {
    if (solo && !solo(e)) return e;
    const t = el.tocar(e, parche);
    return "shape" in parche || "role" in parche ? remaquetar(t, m) : t;
  });
  if ("routing" in parche || "waypoints" in parche) out = reruteaTodo(out);
  return out;
}

export function fijarAnclaje(els: readonly Elemento[], ids: Ids, fijar: boolean): Elemento[] {
  let out = els.slice();
  out = mapear(out, ids, (c) => {
    if (el.tipo(c) !== "connector") return c;
    if (!fijar) return el.tocar(c, { fromPort: undefined, toPort: undefined });
    const a = out.find((q) => el.id(q) === el.desdeId(c));
    const b = out.find((q) => el.id(q) === el.hastaId(c));
    const pts = Array.isArray(c.points) ? c.points : [];
    const p = (v: Json | undefined) => (typeof v === "object" && v !== null && !Array.isArray(v) ? { x: num(v.x) ?? 0, y: num(v.y) ?? 0 } : undefined);
    const p0 = p(pts[0]), pN = p(pts[pts.length - 1]);
    if (!a || !b || !p0 || !pN) return c;
    return el.tocar(c, { fromPort: ladoMasCercano(obstaculoDe(a), p0), toPort: ladoMasCercano(obstaculoDe(b), pN) });
  });
  return reruteaTodo(out);
}


export type Movimiento = "alFrente" | "adelante" | "atras" | "alFondo";
export const NOMBRE_MOVIMIENTO: Record<Movimiento, string> = {
  alFrente: "traer al frente", adelante: "una capa adelante", atras: "una capa atrás", alFondo: "enviar al fondo",
};

export function reordenar(ids: readonly string[], seleccion: Ids, mov: Movimiento): string[] | null {
  const sel = ids.filter((i) => seleccion.has(i));
  if (sel.length === 0 || sel.length >= ids.length) return null;
  let out = ids.slice();
  switch (mov) {
    case "alFrente": out = [...ids.filter((i) => !seleccion.has(i)), ...sel]; break;
    case "alFondo": out = [...sel, ...ids.filter((i) => !seleccion.has(i))]; break;
    case "adelante":
      for (let i = out.length - 2; i >= 0; i--) {
        if (seleccion.has(out[i]) && !seleccion.has(out[i + 1])) [out[i], out[i + 1]] = [out[i + 1], out[i]];
      }
      break;
    case "atras":
      for (let i = 1; i < out.length; i++) {
        if (seleccion.has(out[i]) && !seleccion.has(out[i - 1])) [out[i], out[i - 1]] = [out[i - 1], out[i]];
      }
      break;
  }
  return out.every((v, i) => v === ids[i]) ? null : out;
}

export function juntar(ids: readonly string[], grupo: Ids): string[] | null {
  const miembros = ids.filter((i) => grupo.has(i));
  if (miembros.length < 2) return null;
  const resto = ids.filter((i) => !grupo.has(i));
  let masAlto = -1;
  ids.forEach((i, k) => { if (grupo.has(i)) masAlto = k; });
  const corte = ids.slice(0, masAlto).filter((i) => !grupo.has(i)).length;
  const out = [...resto.slice(0, corte), ...miembros, ...resto.slice(corte)];
  return out.every((v, i) => v === ids[i]) ? null : out;
}

export function apilar(els: readonly Elemento[], seleccion: Ids, mov: Movimiento): Elemento[] {
  const ordenados = els.map((e, i) => ({ e, i })).sort((a, b) => el.z(a.e) - el.z(b.e) || a.i - b.i).map((q) => q.e);
  const nuevo = reordenar(ordenados.map(el.id), seleccion, mov);
  if (!nuevo) return els.slice();
  const z = new Map(nuevo.map((id, i) => [id, i]));
  return els.map((e) => {
    const nz = z.get(el.id(e));
    return nz !== undefined && nz !== el.z(e) ? el.tocar(e, { zIndex: nz }) : e;
  });
}


export function borrar(els: readonly Elemento[], ids: Ids): Elemento[] {
  const fuera = new Set(els.filter((e) => ids.has(el.id(e)) && !el.bloqueado(e)).map(el.id));
  let out = els.filter((e) => !fuera.has(el.id(e)));
  const h = huerfanos(out);
  out = out.filter((e) => !h.has(el.id(e)));
  return out;
}

export function duplicar(els: readonly Elemento[], ids: Ids, desp = 24): { els: Elemento[]; nuevos: string[] } {
  const originales = els.filter((e) => ids.has(el.id(e)));
  if (originales.length === 0) return { els: els.slice(), nuevos: [] };
  const mapa = new Map<string, string>();
  for (const o of originales) mapa.set(el.id(o), crear.nuevoId(el.tipo(o)));
  const z = els.reduce((a, e) => Math.max(a, el.z(e)), 0) + 1;
  const copias: Elemento[] = [];
  originales.forEach((o, i) => {
    let c: Elemento = { ...o, id: mapa.get(el.id(o))!, zIndex: z + i };
    if (el.tipo(o) === "connector") {
      const d = el.desdeId(o), h = el.hastaId(o);
      const nd = d === undefined ? undefined : mapa.get(d), nh = h === undefined ? undefined : mapa.get(h);
      if (nd === undefined || nh === undefined) return;
      c = { ...c, fromId: nd, toId: nh };
    } else {
      c = el.mover(c, desp, desp);
    }
    copias.push(c);
  });
  return { els: reruteaTodo([...els, ...copias]), nuevos: copias.map(el.id) };
}

export function agrupar(els: readonly Elemento[], ids: Ids): Elemento[] {
  if (ids.size < 2) return els.slice();
  const g = crear.nuevoId("g");
  const ordenados = els.map((e, i) => ({ e, i })).sort((a, b) => el.z(a.e) - el.z(b.e) || a.i - b.i).map((q) => q.e.id as string);
  const nuevo = juntar(ordenados, ids);
  const z = nuevo ? new Map(nuevo.map((id, i) => [id, i])) : undefined;
  return els.map((e) => {
    let out = e;
    if (ids.has(el.id(e))) out = el.tocarSinFijar(out, { groupId: g });
    const nz = z?.get(el.id(e));
    if (nz !== undefined && nz !== el.z(e)) out = el.tocar(out, { zIndex: nz });
    return out;
  });
}

export function desagrupar(els: readonly Elemento[], ids: Ids): Elemento[] {
  const grupos = new Set(els.filter((e) => ids.has(el.id(e))).map((e) => texto(e.groupId)).filter((g): g is string => g !== undefined));
  if (grupos.size === 0) return els.slice();
  return els.map((e) => {
    const g = texto(e.groupId);
    return g !== undefined && grupos.has(g) ? el.tocarSinFijar(e, { groupId: undefined }) : e;
  });
}
