import { modoActual } from "./modo";

export type FalloNube =
  | { tipo: "rechazo"; http: number; aviso: string }
  | { tipo: "limite"; http: 429; reintentarEnS: number; aviso: string }
  | { tipo: "incierto"; aviso: string };

function textoDe(e: unknown): string {
  if (e instanceof Error) return e.message;
  const m = (e as { mensaje?: unknown } | null)?.mensaje;
  return typeof m === "string" ? m : "";
}

export function clasificarFalloNube(e: unknown, modo: string = modoActual().tipo): FalloNube | null {
  const codigo = (e as { codigo?: unknown } | null)?.codigo;
  const aviso = textoDe(e);
  if (codigo === "rechazo") return { tipo: "rechazo", http: Number(/^HTTP (\d{3})/.exec(aviso)?.[1] ?? 400), aviso };
  if (codigo === "limite") return { tipo: "limite", http: 429, reintentarEnS: Number(/reintentar en (\d+) s/.exec(aviso)?.[1] ?? 30), aviso };
  if (codigo === "io" && modo === "nube") return { tipo: "incierto", aviso };
  return null;
}
