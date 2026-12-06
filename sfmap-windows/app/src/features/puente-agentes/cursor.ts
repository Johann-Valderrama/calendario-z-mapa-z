const PREFIJO = "c1.";

export interface Cursor { h: string; o: number; f: string; v?: number }

const aB64 = (s: string) => btoa(String.fromCharCode(...new TextEncoder().encode(s))).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");

function deB64(s: string): string {
  const b = atob(s.replace(/-/g, "+").replace(/_/g, "/"));
  return new TextDecoder().decode(Uint8Array.from(b, (c) => c.charCodeAt(0)));
}

export const codificar = (c: Cursor): string => PREFIJO + aB64(JSON.stringify(c));

export function decodificar(texto: string, herramienta: string): Cursor | null {
  if (!texto.startsWith(PREFIJO)) return null;
  try {
    const c = JSON.parse(deB64(texto.slice(PREFIJO.length))) as Partial<Cursor>;
    if (c.h !== herramienta || typeof c.o !== "number" || !Number.isInteger(c.o) || c.o < 0 || typeof c.f !== "string") return null;
    if (c.v !== undefined && typeof c.v !== "number") return null;
    return c as Cursor;
  } catch {
    return null;
  }
}

export interface Pagina<T> { items: T[]; siguiente: string | null }

export function paginar<T>(todo: readonly T[], desde: number, limite: number, base: Omit<Cursor, "o">): Pagina<T> {
  const items = todo.slice(desde, desde + limite);
  const fin = desde + items.length;
  return { items, siguiente: fin < todo.length ? codificar({ ...base, o: fin }) : null };
}
