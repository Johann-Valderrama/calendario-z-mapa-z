import type { PeticionRegistrada, ServidorGoogleFalso } from "../sync-google/servidor-google-falso.mjs";

export { calendariosDeCache, geventosDeCache } from "../sync-google/servidor-google-falso.mjs";
export type { PeticionRegistrada };

export type RespuestaForzada = { estado: number; cuerpo: unknown };

export const ERRORES: Record<"401" | "404" | "403" | "410" | "instancia" | "json" | "duplicado" | "idInvalido", () => RespuestaForzada> & {
  sinHora(cual: string): RespuestaForzada;
};

export interface ServidorEscrituras extends ServidorGoogleFalso {
  modoEscritura: { rechazar: ((p: PeticionRegistrada) => RespuestaForzada | null | undefined | false) | null };
  series: Map<string, { cal: string; g: Record<string, unknown> }>;
  evento(cal: string, id: string): Record<string, unknown> | null;
  escrituras(): PeticionRegistrada[];
}

type OpcionesServidor = {
  cuentas: Record<string, { client_id: string; client_secret: string; refresh_token: string }>;
  calendarios: Record<string, Record<string, unknown>[]>;
  eventos?: Record<string, Record<string, unknown>[]>;
  expiresIn?: number;
};

export function crearServidorEscrituras(o: OpcionesServidor): Promise<ServidorEscrituras>;
export function crearServidorEscriturasDeCache(
  state: unknown,
  cuentas: OpcionesServidor["cuentas"],
  extra?: { expiresIn?: number },
): Promise<ServidorEscrituras>;
