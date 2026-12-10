import { aplicarTipografia, leerColor, paletas, ponerColor, ponerTrazo, rgba, hex, type MedidorBarra, type Tipografia } from "../barra-contextual";
import { el, num, type Elemento, type Json } from "../modelo";

export interface Estilo {
  relleno?: string; borde?: string; color_texto?: string; resaltado?: string;
  linea?: string; grosor?: number; esquinas?: number; opacidad?: number;
  tamano?: number; peso?: number; negrita?: boolean; cursiva?: boolean; subrayado?: boolean; tachado?: boolean;
  familia?: string; alineacion?: string; tinte?: string; clase?: string; punta_inicio?: string; punta_fin?: string;
}

export type CampoEstilo = keyof Estilo;

const LETRA: CampoEstilo[] = ["tamano", "peso", "negrita", "cursiva", "subrayado", "tachado", "familia"];
const COLOR_LETRA: CampoEstilo[] = ["color_texto", "resaltado"];
const CONTORNO: CampoEstilo[] = ["borde", "linea", "grosor", "esquinas"];

const ADMITIDOS: Record<string, CampoEstilo[]> = {
  shape: ["relleno", ...CONTORNO, ...COLOR_LETRA, ...LETRA, "alineacion", "opacidad"],
  frame: [...CONTORNO, ...COLOR_LETRA, "alineacion", "tinte", "opacidad"],
  text: [...COLOR_LETRA, ...LETRA, "alineacion", "opacidad"],
  table: [...COLOR_LETRA, ...LETRA, "opacidad"],
  code: [...COLOR_LETRA, ...LETRA, "opacidad"],
  image: ["opacidad"],
  embed: ["opacidad"],
  ink: ["borde", "grosor", "opacidad"],
  connector: ["clase", "punta_inicio", "punta_fin", "opacidad"],
};

export const admitidosEn = (tipoDoc: string): CampoEstilo[] => ADMITIDOS[tipoDoc] ?? ["opacidad"];

const LINEAS: Record<string, string> = { solido: "solid", discontinuo: "dashed", punteado: "dotted" };
const LINEAS_INV: Record<string, string> = { solid: "solido", dashed: "discontinuo", dotted: "punteado" };
const ALINEACIONES: Record<string, string> = { izquierda: "left", centro: "center", derecha: "right" };
const ALINEACIONES_INV: Record<string, string> = { left: "izquierda", center: "centro", right: "derecha" };
const PUNTAS = paletas.PUNTAS.map(([k]) => k);
const CLASES = paletas.CLASES.map(([k]) => k);
const FAMILIAS = paletas.FAMILIAS.map((f) => f.id);
const ALFA_RESALTADO = 0.55;

type Paleta = "relleno" | "trazo" | "resaltado";
const MUESTRAS: Record<Paleta, readonly paletas.Muestra[]> = {
  relleno: [...paletas.MARCA, ...paletas.RELLENOS],
  trazo: [...paletas.MARCA, ...paletas.TRAZOS],
  resaltado: paletas.RESALTADOS,
};
const PALETA_DE: Partial<Record<CampoEstilo, Paleta>> = { relleno: "relleno", borde: "trazo", color_texto: "trazo", resaltado: "resaltado" };

export const nombresDe = (p: Paleta) => ["tema", ...MUESTRAS[p].map((m) => m.id)];

/** Un color del agente en el formato que deja la mano: `null` vuelve al tema; `undefined`, no se entiende. */
export function colorDe(valor: string, p: Paleta): string | null | undefined {
  const v = valor.trim().toLowerCase();
  if (v === "tema") return null;
  const m = MUESTRAS[p].find((x) => x.id === v);
  if (m) return m.color;
  if (!/^(#|rgba?\()/i.test(valor.trim())) return undefined;
  const rgb = leerColor(valor);
  if (!rgb) return undefined;
  return p === "resaltado" ? rgba(rgb, ALFA_RESALTADO) : hex(rgb);
}

export interface Rechazo { campo: string; esperado: string }

/** Revisa `estilo` contra el tipo del documento y la familia que quedaria. `pre` es el camino del campo (p. ej. `elementos[0].estilo`). */
export function revisarEstilo(s: Estilo, tipoDoc: string, pre: string, familiaActual?: string): Rechazo | null {
  const validos = admitidosEn(tipoDoc);
  for (const k of Object.keys(s) as CampoEstilo[]) {
    if (s[k] === undefined) continue;
    if (!validos.includes(k)) return { campo: `${pre}.${k}`, esperado: `un campo de estilo que admita ese tipo (${tipoDoc}): ${validos.join(", ")}` };
  }
  for (const k of ["relleno", "borde", "color_texto", "resaltado"] as const) {
    const v = s[k];
    if (v === undefined) continue;
    const p = tipoDoc === "ink" && k === "borde" ? "trazo" : PALETA_DE[k]!;
    if (colorDe(v, p) === undefined) return { campo: `${pre}.${k}`, esperado: `un nombre de la paleta (${nombresDe(p).join(", ")}) o un color #rrggbb` };
  }
  if (s.linea !== undefined && !(s.linea in LINEAS)) return { campo: `${pre}.linea`, esperado: "uno de \"solido\", \"discontinuo\", \"punteado\"" };
  if (s.alineacion !== undefined && !(s.alineacion in ALINEACIONES)) return { campo: `${pre}.alineacion`, esperado: "uno de \"izquierda\", \"centro\", \"derecha\"" };
  if (s.familia !== undefined && !FAMILIAS.includes(s.familia)) return { campo: `${pre}.familia`, esperado: `uno de ${FAMILIAS.join(", ")}` };
  if (s.clase !== undefined && !CLASES.includes(s.clase)) return { campo: `${pre}.clase`, esperado: `uno de ${CLASES.join(", ")}` };
  for (const k of ["punta_inicio", "punta_fin"] as const) {
    if (s[k] !== undefined && !PUNTAS.includes(s[k]!)) return { campo: `${pre}.${k}`, esperado: `uno de ${PUNTAS.join(", ")}` };
  }
  if (s.tinte !== undefined && !(paletas.TINTES as readonly string[]).includes(s.tinte)) return { campo: `${pre}.tinte`, esperado: `uno de ${paletas.TINTES.join(", ")}` };
  if (s.peso !== undefined && s.negrita !== undefined) return { campo: `${pre}.negrita`, esperado: "`negrita` o `peso`, no los dos" };
  if (tipoDoc === "ink" && s.grosor !== undefined && (s.grosor < 1 || s.grosor > 26)) return { campo: `${pre}.grosor`, esperado: "un número de 1 a 26 (grosor de la tinta)" };
  if (tipoDoc !== "ink" && s.grosor !== undefined && s.grosor > 12) return { campo: `${pre}.grosor`, esperado: "un número de 0 a 12 (grosor del borde, como el deslizador de la mano)" };
  if (s.peso !== undefined) {
    const familia = s.familia ?? familiaActual ?? "montserrat";
    const pesos = paletas.PESOS[familia] ?? [];
    if (!pesos.includes(s.peso)) return { campo: `${pre}.peso`, esperado: `uno de ${pesos.join(", ")} (los pesos de ${familia})` };
  }
  return null;
}

const solo = (e: Elemento) => new Set([el.id(e)]);

/** Aplica `estilo` con las mismas acciones de la barra de la mano (color, trazo, tipografía y parches), en ese orden. */
export function aplicarEstilo(e0: Elemento, s: Estilo, m: MedidorBarra): Elemento {
  let e = e0;
  const tipo = el.tipo(e);
  if (tipo === "ink") {
    if (s.borde !== undefined) e = el.ponerColorTinta(e, colorDe(s.borde, "trazo") ?? null);
    if (s.grosor !== undefined) e = el.tocar(e, { size: s.grosor });
  } else {
    const campos: Record<string, string | null> = {};
    if (s.relleno !== undefined) campos.fill = colorDe(s.relleno, "relleno") ?? null;
    if (s.borde !== undefined) campos.stroke = colorDe(s.borde, "trazo") ?? null;
    if (s.color_texto !== undefined) campos.text = colorDe(s.color_texto, "trazo") ?? null;
    if (s.resaltado !== undefined) campos.highlight = colorDe(s.resaltado, "resaltado") ?? null;
    if (Object.keys(campos).length) e = ponerColor([e], solo(e), campos)[0];
    const t: { style?: string; width?: number; radius?: number } = {};
    if (s.linea !== undefined) t.style = LINEAS[s.linea];
    if (s.grosor !== undefined) t.width = s.grosor;
    if (s.esquinas !== undefined) t.radius = s.esquinas;
    if (Object.keys(t).length) e = ponerTrazo([e], solo(e), t)[0];
  }
  const tip: Tipografia = {};
  if (s.familia !== undefined) tip.familia = s.familia;
  if (s.peso !== undefined) tip.peso = s.peso;
  if (s.negrita !== undefined) tip.peso = s.negrita ? 700 : 400;
  if (s.cursiva !== undefined) tip.cursiva = s.cursiva;
  if (s.subrayado !== undefined) tip.subrayado = s.subrayado;
  if (s.tachado !== undefined) tip.tachado = s.tachado;
  if (s.tamano !== undefined) tip.tamano = s.tamano;
  if (s.alineacion !== undefined) tip.alineacion = ALINEACIONES[s.alineacion];
  if (Object.keys(tip).length) e = aplicarTipografia(e, tip, m);
  const parche: Record<string, Json | undefined> = {};
  if (s.opacidad !== undefined) parche.opacity = Math.round(s.opacidad * 100) / 100;
  if (s.tinte !== undefined) parche.tint = s.tinte;
  if (s.clase !== undefined) parche.kind = s.clase;
  if (s.punta_inicio !== undefined) parche.headStart = s.punta_inicio;
  if (s.punta_fin !== undefined) Object.assign(parche, { headEnd: s.punta_fin, arrowEnd: s.punta_fin !== "ninguna" });
  if (Object.keys(parche).length) e = el.tocar(e, parche);
  return e;
}

const obj = (v: Json | undefined) => (typeof v === "object" && v !== null && !Array.isArray(v) ? v : undefined);
const cad = (v: Json | undefined) => (typeof v === "string" ? v : undefined);

function nombreDeColor(v: string | undefined, p: Paleta): string {
  if (v === undefined) return "tema";
  return MUESTRAS[p].find((m) => m.color?.toLowerCase() === v.toLowerCase())?.id ?? v;
}

function estiloTexto(e: Elemento): Record<string, Json> | undefined {
  const t = el.tipo(e);
  if (t === "text" || t === "table" || t === "code") return obj(e.style) as Record<string, Json> | undefined;
  if (t === "shape") {
    const partes = Array.isArray(e.text) ? e.text : [];
    return obj(obj(partes[0])?.style) as Record<string, Json> | undefined;
  }
  return undefined;
}

/** Lo que el elemento tiene hoy en los campos pedidos, con el vocabulario de `estilo`. `null`: viene del tema o del rol. */
export function estiloLeido(e: Elemento, campos: readonly CampoEstilo[]): Record<string, Json> {
  const color = el.tipo(e) === "ink" ? undefined : obj(e.color);
  const explicito = color && color.explicit === true ? color : undefined;
  const trazo = obj(e.trazo);
  const trazoExp = trazo && trazo.explicit === true ? trazo : undefined;
  const st = estiloTexto(e);
  const out: Record<string, Json> = {};
  for (const k of campos) {
    switch (k) {
      case "relleno": out[k] = nombreDeColor(cad(explicito?.fill), "relleno"); break;
      case "borde": out[k] = el.tipo(e) === "ink" ? nombreDeColor(el.colorTinta(e), "trazo") : nombreDeColor(cad(explicito?.stroke), "trazo"); break;
      case "color_texto": out[k] = nombreDeColor(cad(explicito?.text), "trazo"); break;
      case "resaltado": out[k] = nombreDeColor(cad(explicito?.highlight), "resaltado"); break;
      case "linea": out[k] = LINEAS_INV[cad(trazoExp?.style) ?? ""] ?? null; break;
      case "grosor": out[k] = el.tipo(e) === "ink" ? num(e.size) ?? null : num(trazoExp?.width) ?? null; break;
      case "esquinas": out[k] = num(trazoExp?.radius) ?? null; break;
      case "opacidad": out[k] = el.opacidad(e); break;
      case "tamano": out[k] = num(st?.size) ?? null; break;
      case "peso": out[k] = num(st?.weight) ?? null; break;
      case "negrita": out[k] = st ? (num(st.weight) ?? 500) >= 600 : null; break;
      case "cursiva": out[k] = st ? st.italic === true : null; break;
      case "subrayado": out[k] = st ? st.underline === true : null; break;
      case "tachado": out[k] = st ? st.strike === true : null; break;
      case "familia": out[k] = cad(st?.family) ?? null; break;
      case "alineacion": out[k] = ALINEACIONES_INV[cad(e.textAlign) ?? cad(e.align) ?? ""] ?? null; break;
      case "tinte": out[k] = cad(e.tint) ?? "neutro"; break;
      case "clase": out[k] = cad(e.kind) ?? "flujo"; break;
      case "punta_inicio": out[k] = cad(e.headStart) ?? "ninguna"; break;
      case "punta_fin": out[k] = cad(e.headEnd) ?? (e.arrowEnd === false ? "ninguna" : "flecha"); break;
    }
  }
  return out;
}

export const familiaDe = (e: Elemento): string | undefined => cad(estiloTexto(e)?.family);
