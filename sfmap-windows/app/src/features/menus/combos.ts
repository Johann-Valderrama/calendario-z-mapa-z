import { esMac, teclasPara } from "../plataforma";

const CODIGOS: Record<string, string> = {
  ",": "Comma", ".": "Period", "/": "Slash", "[": "BracketLeft", "]": "BracketRight", "=": "Equal", "-": "Minus",
};

export function eventoDeCombo(combo: string): KeyboardEventInit {
  const partes = combo.split("+");
  const tecla = partes.pop() as string;
  const mods = partes.map((m) => m.trim().toLowerCase());
  const code = /^[a-z]$/i.test(tecla) ? `Key${tecla.toUpperCase()}` : /^[0-9]$/.test(tecla) ? `Digit${tecla}` : (CODIGOS[tecla] ?? tecla);
  return {
    key: tecla.length === 1 ? tecla.toLowerCase() : tecla,
    code,
    ctrlKey: mods.includes("ctrl") && !esMac(),
    metaKey: mods.includes("ctrl") && esMac(),
    shiftKey: mods.includes("shift"),
    altKey: mods.includes("alt"),
    bubbles: true,
    cancelable: true,
  };
}

export const rotuloDeCombo = (combo: string): string =>
  teclasPara(combo.replace(/\bShift\b/g, "Mayús").replace(/\bPageDown\b/g, "AvPág").replace(/\bPageUp\b/g, "RePág"));
