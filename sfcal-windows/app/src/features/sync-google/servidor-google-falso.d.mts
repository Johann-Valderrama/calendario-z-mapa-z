export interface PeticionRegistrada {
  metodo: string;
  ruta: string;
  /** Query cruda, tal como llegó (sin el "?"). */
  query: string;
  consulta: Record<string, string>;
  autorizacion: string | null;
  contentType: string | null;
  cuerpo: string;
  /** Cuenta del Bearer, si es un access token vigente o vencido emitido aquí. */
  cuenta: string | null;
  instante: number;
}

export interface ServidorGoogleFalso {
  puerto: number;
  base: string;
  peticiones: PeticionRegistrada[];
  emitidos: { access: string[] };
  modo: {
    tamPagina: number;
    expiresIn: number;
    rechazar: ((p: PeticionRegistrada) => { estado: number; cuerpo: unknown } | null | undefined | false) | null;
    retener: ((p: PeticionRegistrada) => Promise<void> | null | undefined) | null;
  };
  poner(cal: string, g: Record<string, unknown>): void;
  cambiar(cal: string, id: string, cambios: Record<string, unknown>): void;
  borrar(cal: string, id: string): void;
  invalidarSync(cal: string): void;
  vencerAccesos(): void;
  eventos(cal: string): Record<string, unknown>[];
  secretos(): string[];
  cerrar(): Promise<void>;
}

export function geventosDeCache(state: unknown): Record<string, Record<string, unknown>[]>;
export function calendariosDeCache(state: unknown): Record<string, Record<string, unknown>[]>;
export function crearServidorGoogleFalso(o: {
  cuentas: Record<string, { client_id: string; client_secret: string; refresh_token: string }>;
  calendarios: Record<string, Record<string, unknown>[]>;
  eventos?: Record<string, Record<string, unknown>[]>;
  expiresIn?: number;
}): Promise<ServidorGoogleFalso>;
