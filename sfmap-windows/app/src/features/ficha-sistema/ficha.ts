import { el, type Elemento, type Json } from "../modelo";

const texto = (v: Json | undefined): string | undefined => (typeof v === "string" ? v : undefined);
const lista = (v: Json | undefined): Json[] => (Array.isArray(v) ? v : []);
const campo = (v: Json | undefined, k: string): Json | undefined =>
  typeof v === "object" && v !== null && !Array.isArray(v) ? v[k] : undefined;

export const tiene = (e: Elemento): boolean => e.relation !== undefined || e.evidence !== undefined || e.decision !== undefined;

const ESTADOS = new Map([
  ["observed", "Observado"], ["declared", "Declarado por su autor"], ["proposed", "Propuesto; no implementado"], ["inferred", "Inferido; por verificar"],
]);
const estado = (s: string | undefined): string => ESTADOS.get(s ?? "") ?? "Sin verificar";

function nombreDe(id: string | undefined, elementos: readonly Elemento[]): string {
  const n = id === undefined ? undefined : elementos.find((x) => el.id(x) === id);
  if (id === undefined || !n) return id ?? "Sin nodo";
  const ligado = el.tipo(n) === "shape" && Array.isArray(n.text) ? n.text : undefined;
  return texto(n.name) ?? el.titulo(n) ?? el.textoLibre(n) ?? (ligado && ligado.length > 0 ? texto(campo(ligado[0], "text")) ?? "" : undefined) ?? id;
}

export const tituloDe = (e: Elemento, elementos: readonly Elemento[]): string => texto(e.name) ?? el.etiqueta(e) ?? nombreDe(el.id(e), elementos);

export function markdown(e: Elemento, elementos: readonly Elemento[]): string {
  const partes = [`# ${tituloDe(e, elementos)}`];
  const r = e.relation;
  if (r !== undefined) {
    const desde = el.desdeId(e), hasta = el.hastaId(e);
    partes.push(
      `**${nombreDe(desde, elementos)} → ${nombreDe(hasta, elementos)}**`,
      texto(campo(r, "action")) ?? el.etiqueta(e) ?? "Relación sin acción documentada",
      `Estado: ${estado(texto(campo(r, "status")))}`,
    );
    const condicion = texto(campo(r, "condition"));
    if (condicion !== undefined) partes.push(`Condición: ${condicion}`);
    if (desde !== undefined) partes.push(`[Ver origen](node:${desde}) · [Ver destino](node:${hasta ?? desde})`);
  }
  const fuentes = [...lista(e.evidence), ...lista(campo(r, "evidence"))];
  if (fuentes.length > 0) {
    partes.push("## Evidencia");
    for (const f of fuentes) {
      const rotulo = texto(campo(f, "title")) ?? "Fuente";
      const url = texto(campo(f, "url"));
      partes.push(`- ${url !== undefined ? `[${rotulo}](${url})` : rotulo} · ${texto(campo(f, "date")) ?? "sin fecha"} · ${estado(texto(campo(f, "status")))}`);
    }
  } else {
    partes.push("Sin evidencia adjunta. La conexión por sí sola no prueba el recorrido.");
  }
  const d = e.decision;
  if (d !== undefined) {
    partes.push("## Decisión");
    for (const [k, n] of [["question", "Pregunta"], ["hypothesis", "Hipótesis"], ["change", "Cambio propuesto"], ["measure", "Cómo comprobarlo"],
      ["status", "Estado"], ["result", "Resultado"]] as const) {
      const s = texto(campo(d, k));
      if (s !== undefined) partes.push(`**${n}:** ${s}`);
    }
    if (texto(campo(d, "result")) === undefined) partes.push("Resultado: todavía no medido.");
  }
  const nota = texto(e.note);
  if (nota !== undefined) partes.push(nota);
  return partes.join("\n\n");
}
