import { casa, parsearCombo, type Combo, type EventoTecla } from "../lienzo";
import { GRUPOS, type EntradaMenu } from "../menus/entradas-publicas";

const DEL_EDITOR_DE_TEXTO = new Set(["cortar", "pegar"]);

let combos: Combo[] | null = null;

const delMenu = (): Combo[] =>
  (combos ??= GRUPOS.flatMap((g) => g.entradas)
    .filter((e): e is EntradaMenu & { combo: string } => e !== "---" && !!e.combo && !DEL_EDITOR_DE_TEXTO.has(e.id))
    .map((e) => parsearCombo(e.combo)));

export const esAtajoDeMenu = (ev: EventoTecla): boolean => delMenu().some((c) => casa(c, ev, false) || casa(c, ev, true));
