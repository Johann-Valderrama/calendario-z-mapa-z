import type { PeticionRegistrada, ServidorEscrituras } from "../escritura-google/servidor-escrituras-falso.mjs";

export { calendariosDeCache, geventosDeCache } from "../escritura-google/servidor-escrituras-falso.mjs";
export type { PeticionRegistrada };

export const ID_ESPEJO: string;

export interface EstadoEspejoFalso {
  id: string;
  cuenta: string;
  /** Está en `calendarList` (creado por POST o sembrado con `existe`). */
  creado: boolean;
  /** Veces que llegó un POST /calendars que lo creó. */
  creaciones: number;
  /** Último `colorId` recibido por PATCH de su entrada en la lista. */
  colorId: string | null;
}

export interface ServidorEspejo extends ServidorEscrituras {
  espejo: EstadoEspejoFalso;
  eventosEspejo(): Record<string, unknown>[];
}

type OpcionesEspejo = { cuenta?: string; id?: string; existe?: boolean; summary?: string };
type OpcionesServidor = {
  cuentas: Record<string, { client_id: string; client_secret: string; refresh_token: string }>;
  calendarios: Record<string, Record<string, unknown>[]>;
  eventos?: Record<string, Record<string, unknown>[]>;
  expiresIn?: number;
  espejo?: OpcionesEspejo;
};

export function crearServidorEspejo(o: OpcionesServidor): Promise<ServidorEspejo>;
export function crearServidorEspejoDeCache(
  state: unknown,
  cuentas: OpcionesServidor["cuentas"],
  extra?: { expiresIn?: number; espejo?: OpcionesEspejo },
): Promise<ServidorEspejo>;
