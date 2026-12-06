
export type Plataforma = "mac" | "windows";

let forzada: Plataforma | null = null;

export function forzarPlataforma(p: Plataforma | null): void {
  forzada = p;
}

export function plataforma(): Plataforma {
  if (forzada) return forzada;
  if (typeof navigator === "undefined") return "windows";
  return /^Mac/i.test(navigator.platform ?? "") || /Macintosh|Mac OS X/i.test(navigator.userAgent ?? "") ? "mac" : "windows";
}

export const esMac = (): boolean => plataforma() === "mac";

export function principalPulsada(e: Pick<KeyboardEvent, "ctrlKey" | "metaKey">): boolean {
  return esMac() ? e.metaKey : e.ctrlKey;
}

export function ajenaPulsada(e: Pick<KeyboardEvent, "ctrlKey" | "metaKey">): boolean {
  return esMac() ? e.ctrlKey : e.metaKey;
}

const SIMBOLOS_MAC: Record<string, string> = { ctrl: "⌘", cmd: "⌘", shift: "⇧", alt: "⌥", retroceso: "⌫", enter: "↩" };

export function etiquetaTecla(tecla: string, p: Plataforma = plataforma()): string {
  if (p !== "mac") return tecla;
  if (tecla === "-") return "−";
  return SIMBOLOS_MAC[tecla.toLowerCase()] ?? tecla;
}

export function textoCombo(combo: string, p: Plataforma = plataforma()): string {
  if (p !== "mac") return combo;
  const partes = combo.split("+");
  let tecla = partes.pop() as string;
  if (tecla === "" && partes[partes.length - 1] === "") {
    partes.pop();
    tecla = "+";
  }
  return [...partes, tecla].map((k) => etiquetaTecla(k, p)).join("");
}
