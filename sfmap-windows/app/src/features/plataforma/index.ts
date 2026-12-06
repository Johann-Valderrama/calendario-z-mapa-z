export type Plataforma = "mac" | "windows";

let forzada: Plataforma | null = null;

export function plataforma(): Plataforma {
  if (forzada) return forzada;
  const g = globalThis as { window?: unknown; navigator?: { platform?: string; userAgent?: string } };
  const n = g.window === undefined ? undefined : g.navigator;
  return /mac/i.test(n?.platform ?? "") || /Macintosh/.test(n?.userAgent ?? "") ? "mac" : "windows";
}

export const esMac = (): boolean => plataforma() === "mac";

export function forzarPlataforma(p: Plataforma | null): void { forzada = p; }

export function teclasPara(texto: string, p: Plataforma = plataforma()): string {
  if (p !== "mac") return texto;
  return texto
    .replace(/\bAlt\+F4\b/g, "⌘Q")
    .replace(/\bCtrl \+ \/ Ctrl −/g, "⌘+ / ⌘−")
    .replace(/\bCtrl ?\+ ?(?=(clic|rueda)\b)/g, "⌘ + ")
    .replace(/\b(Mayús|Shift) ?\+ ?(?=(clic|rueda|arrastrar)\b)/g, "⇧ + ")
    .replace(/\bAlt ?\+ ?(?=(clic|rueda|arrastrar)\b)/g, "⌥ + ")
    .replace(/\bCtrl ?\+ ?/g, "⌘")
    .replace(/\b(Mayús|Shift) ?\+ ?/g, "⇧")
    .replace(/\bAlt ?\+ ?/g, "⌥")
    .replace(/\bCtrl\b/g, "⌘");
}
