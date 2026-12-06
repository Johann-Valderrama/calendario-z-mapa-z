
export type TipoSFError = "auth" | "http" | "gone" | "noToken";

export class SFError extends Error {
  private constructor(readonly tipo: TipoSFError, readonly descripcion: string, readonly codigo: number | null = null) {
    super(descripcion);
    this.name = "SFError";
  }
  static auth(m: string): SFError { return new SFError("auth", `auth: ${m}`); }
  static http(c: number, m: string): SFError { return new SFError("http", `HTTP ${c}: ${m}`, c); }
  static gone(): SFError { return new SFError("gone", "syncToken expirado (410)", 410); }
  static noToken(l: string): SFError { return new SFError("noToken", `sin token para ${l}`); }
  override toString(): string { return this.descripcion; }
}

export function describir(e: unknown): string {
  if (e instanceof SFError) return e.descripcion;
  if (e instanceof Error) return e.message;
  if (e && typeof e === "object" && "mensaje" in e) return String((e as { mensaje: unknown }).mensaje);
  return String(e);
}

export function prefijo(s: string, n: number): string {
  return Array.from(s).slice(0, n).join("");
}
