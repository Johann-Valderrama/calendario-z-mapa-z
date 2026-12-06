import type { Atajo, Lienzo } from "../lienzo";
import { el, type Elemento } from "../modelo";

const regionDe = (e: Elemento | undefined): string | undefined => {
  const r = e?.origin?.regionId;
  return typeof r === "string" ? r : undefined;
};

export function idsDelDiagrama(l: Lienzo): string[] {
  const primero = l.seleccion.lista[0];
  if (primero === undefined) return l.elementos.map(el.id);
  const region = regionDe(l.porId(primero));
  return region === undefined ? [primero] : l.elementos.filter((e) => regionDe(e) === region).map(el.id);
}

export const atajoDiagrama = (): Atajo => ({
  id: "seleccion:diagrama", combo: "Ctrl+Shift+A", prioridad: 500,
  accion: (_ev, l) => { l.seleccion.poner(idsDelDiagrama(l)); },
});
