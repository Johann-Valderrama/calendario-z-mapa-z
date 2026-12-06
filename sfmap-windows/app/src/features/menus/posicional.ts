import { casa, listarAtajos, parsearCombo, type Atajo, type EventoTecla } from "../lienzo";

export interface TeclaPlana {
  key: string;
  code: string;
  metaKey: boolean;
  ctrlKey: boolean;
  shiftKey: boolean;
  altKey: boolean;
  repeat: boolean;
}

export function soloPorPosicion(t: TeclaPlana, atajos: readonly Atajo[] = listarAtajos()): boolean {
  if (!t.metaKey || t.key.length !== 1 || /\p{L}/u.test(t.key)) return false;
  const ev: EventoTecla = {
    tipo: "bajar", tecla: t.key, codigo: t.code, repetida: t.repeat, enCampo: false, original: null,
    mods: { ctrl: true, shift: t.shiftKey, alt: t.altKey, meta: t.ctrlKey },
  };
  const combos = atajos.flatMap((a) => (Array.isArray(a.combo) ? a.combo : [a.combo])).map(parsearCombo).filter((c) => !c.todo);
  return !combos.some((c) => casa(c, ev, false)) && combos.some((c) => casa(c, ev, true));
}
