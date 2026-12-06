import { crear, el, num, type Elemento, type EstiloTexto, type Json, type JsonObjeto, type Medidor } from "../modelo";


export interface MedidorTexto extends Medidor {
  altoNatural(e: EstiloTexto): number;
}

export const EDITABLES = new Set(["shape", "text", "frame", "code"]);

const PAD = crear.PAD;
const objeto = (v: Json | undefined): JsonObjeto | undefined =>
  typeof v === "object" && v !== null && !Array.isArray(v) ? v : undefined;
const cadena = (v: Json | undefined): string | undefined => (typeof v === "string" ? v : undefined);
const partesCrudas = (e: Elemento): Json[] => (Array.isArray(e.text) ? e.text : []);
const kindDe = (p: Json, porDefecto: string) => cadena(objeto(p)?.kind) ?? porDefecto;
const con = (p: Json, parche: JsonObjeto): JsonObjeto => ({ ...(objeto(p) ?? {}), ...parche });

export function estiloDe(v: Json | undefined): EstiloTexto {
  const j = objeto(v);
  const s: EstiloTexto = { family: cadena(j?.family) ?? "montserrat", weight: num(j?.weight) ?? 500, size: num(j?.size) ?? 16 };
  const lh = num(j?.lineHeight), ls = num(j?.letterSpacing);
  if (lh !== undefined) s.lineHeight = lh;
  if (ls !== undefined) s.letterSpacing = ls;
  if (j?.italic === true) s.italic = true;
  if (j?.underline === true) s.underline = true;
  if (j?.strike === true) s.strike = true;
  return s;
}

export const editable = (e: Elemento) => EDITABLES.has(el.tipo(e)) && !el.bloqueado(e) && el.rol(e) !== "widget";

export const esTarjeta = (e: Elemento) => el.tipo(e) === "shape" && partesCrudas(e).some((p) => kindDe(p, "title") === "item");

export function textoEditable(e: Elemento): string {
  switch (el.tipo(e)) {
    case "text": return el.textoLibre(e) ?? "";
    case "shape": {
      const ps = partesCrudas(e);
      if (!esTarjeta(e)) return ps.length ? cadena(objeto(ps[0])?.text) ?? "" : "";
      return ps.filter((p) => ["title", "item"].includes(kindDe(p, "title"))).map((p) => cadena(objeto(p)?.text) ?? "").join("\n");
    }
    case "frame": return el.titulo(e) ?? "";
    case "code": return cadena(e.code) ?? "";
    default: return "";
  }
}

export function parteLigada(e: Elemento, texto: string, m: Medidor, estilo: EstiloTexto = crear.ESTILO_FIGURA): JsonObjeto {
  const inner = Math.max(20, el.ancho(e) - PAD * 2);
  const r = m.ajustar(texto, estilo, { maxAncho: inner, maxAlto: Math.max(20, el.alto(e) - PAD * 2), minTamano: 11 });
  return {
    kind: "title", text: texto, lines: r.lineas,
    x: PAD, y: Math.max(PAD, (el.alto(e) - r.alto) / 2), width: inner, height: r.alto,
    style: el.estiloJson({ ...estilo, size: r.tamano }),
  };
}

export function escribir(e: Elemento, texto: string, m: MedidorTexto): Elemento {
  switch (el.tipo(e)) {
    case "frame": return el.tocar(e, { title: texto });
    case "text": {
      const r = m.cortar(texto, estiloDe(e.style), Math.max(40, el.ancho(e)));
      return el.tocar(e, { text: texto, lines: r.lineas, height: Math.ceil(r.alto) });
    }
    case "shape": {
      const partes = partesCrudas(e);
      if (partes.length === 0) {
        if (texto === "") return e;
        return remaquetar(el.tocar(e, { text: [parteLigada(e, texto, m)] }), m);
      }
      if (esTarjeta(e)) {
        const visible = (p: Json) => ["title", "item"].includes(kindDe(p, "title"));
        const plantillaTitulo = partes.find((p) => kindDe(p, "title") === "title") ?? parteLigada(e, "", m);
        const plantillaItem = partes.find((p) => kindDe(p, "") === "item") ?? plantillaTitulo;
        const resto = partes.filter((p) => !visible(p));
        const lineas = texto.split("\n");
        const titulo = lineas.shift() ?? "";
        const nuevas: Json[] = [con(plantillaTitulo, { kind: "title", text: titulo })];
        for (const l of lineas) {
          const t = l.replace(/^[\t\p{Zs}]+|[\t\p{Zs}]+$/gu, "");
          if (t === "") continue;
          nuevas.push(con(plantillaItem, { kind: "item", text: t }));
        }
        return remaquetar(el.tocar(e, { text: [...nuevas, ...resto] }), m);
      }
      const otras = partes.slice(1);
      return remaquetar(el.tocar(e, { text: [con(partes[0], { text: texto }), ...otras] }), m);
    }
    case "code": {
      const n = Math.max(1, texto.split("\n").length);
      return el.tocar(e, { code: texto, height: 36 + n * estiloDe(e.style).size * 1.5 });
    }
    default: return e;
  }
}

export function remaquetar(e: Elemento, m: MedidorTexto): Elemento {
  const tipo = el.tipo(e);
  if (tipo === "text") {
    const r = m.cortar(el.textoLibre(e) ?? "", estiloDe(e.style), Math.max(40, el.ancho(e)));
    return el.tocar(e, { lines: r.lineas, height: Math.ceil(r.alto) });
  }
  const partes = partesCrudas(e);
  if (tipo !== "shape" || partes.length === 0) return e;
  const ancho = el.ancho(e), alto = el.alto(e);

  if (partes.length === 1 && kindDe(partes[0], "title") === "title") {
    const est = estiloDe(objeto(partes[0])?.style);
    const nueva = parteLigada(e, cadena(objeto(partes[0])?.text) ?? "", m, est);
    return el.tocar(e, { text: [{ ...nueva, style: el.estiloJson({ ...est, size: estiloDe(nueva.style).size }) }] });
  }

  const inner = Math.max(20, ancho - PAD * 2);
  const out: Json[] = [];
  let y = PAD;
  for (const p of partes) {
    const k = kindDe(p, "");
    if (k !== "title" && k !== "item") continue;
    const r = m.cortar(cadena(objeto(p)?.text) ?? "", estiloDe(objeto(p)?.style), inner);
    out.push(con(p, { x: PAD, y, width: inner, height: Math.ceil(r.alto), lines: r.lineas }));
    y += Math.ceil(r.alto) + (k === "title" ? 8 : 4);
  }
  for (const p of partes) {
    if (kindDe(p, "") !== "chip") continue;
    const est = estiloDe(objeto(p)?.style);
    const t = cadena(objeto(p)?.text) ?? "";
    const w = Math.ceil(m.medir(t, est)) + 16;
    const h = Math.ceil(m.altoNatural(est)) + 4;
    out.push(con(p, { x: Math.max(PAD, ancho - PAD - w), y: alto - PAD - h, width: w, height: h, lines: [t] }));
  }
  for (const p of partes) {
    if (kindDe(p, "") !== "caption") continue;
    const anchoPie = Math.max(220, ancho);
    const r = m.cortar(cadena(objeto(p)?.text) ?? "", estiloDe(objeto(p)?.style), anchoPie);
    out.push(con(p, { x: 0, y: alto + 10, width: anchoPie, height: Math.ceil(r.alto), lines: r.lineas }));
  }
  return el.tocar(e, { text: out });
}

export function alineacionDe(e: Elemento): "left" | "center" | "right" {
  const a = cadena(e.textAlign) ?? (el.tipo(e) === "text" ? cadena(e.align) ?? "left" : el.tipo(e) === "code" ? "left" : el.compilado(e) ? "left" : "center");
  return a === "center" ? "center" : a === "right" ? "right" : "left";
}

export interface ConfigEditor {
  caja: { x: number; y: number; width: number; height: number };
  estilo: EstiloTexto;
  centraVertical: boolean;
  multilinea: boolean;
  alineacion: "left" | "center" | "right";
  tarjeta: { titulo: EstiloTexto; item: EstiloTexto } | null;
  texto: string;
}

function estiloDeParte(partes: Json[], kind: string, porDefecto: EstiloTexto): EstiloTexto {
  const p = partes.find((q) => kindDe(q, "title") === kind);
  return p === undefined ? porDefecto : estiloDe(objeto(p)?.style);
}

export function configEditor(e: Elemento): ConfigEditor {
  const tipo = el.tipo(e);
  const esCodigo = tipo === "code";
  const partes = tipo === "shape" ? partesCrudas(e) : [];
  const estilo: EstiloTexto = tipo === "text" ? estiloDe(e.style)
    : esCodigo ? { ...estiloDe(e.style), family: "jetbrains-mono" }
    : partes.length ? estiloDe(objeto(partes[0])?.style)
    : { family: "montserrat", weight: 800, size: 14 };
  const pad = tipo === "shape" ? PAD : esCodigo ? 14 : 0;
  const caja = {
    x: el.x(e) + pad, y: el.y(e) + pad,
    width: Math.max(1, el.ancho(e) - pad * 2), height: Math.max(28, el.alto(e) - pad * 2),
  };
  const tarjeta = esTarjeta(e);
  return {
    caja, estilo, centraVertical: tipo === "shape", multilinea: esCodigo || tarjeta, alineacion: alineacionDe(e),
    tarjeta: tarjeta ? { titulo: estiloDeParte(partes, "title", estilo), item: estiloDeParte(partes, "item", estilo) } : null,
    texto: textoEditable(e),
  };
}

export function decidirEnter(multilinea: boolean, mods: { ctrl: boolean; shift: boolean }): "salto" | "guardar" {
  if (multilinea && !mods.ctrl) return "salto";
  if (mods.shift) return "salto";
  return "guardar";
}
