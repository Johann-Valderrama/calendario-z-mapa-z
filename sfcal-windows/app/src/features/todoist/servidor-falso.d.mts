export interface FixtureTodoist {
  projects: { id: string; name: string }[];
  labels: { name: string }[];
  sections: { id: string; name: string; project_id: string }[];
  tasks: Record<string, unknown>[];
  doneToday: Record<string, unknown>[];
}

export interface PeticionRegistrada {
  metodo: string;
  /** Ruta relativa a `/api/v1/` con su query tal como llegó. */
  ruta: string;
  cuerpo: any;
  autorizacion: string | null;
  contentType: string | null;
}

export interface ServidorFalso {
  puerto: number;
  url: string;
  base: string;
  peticiones: PeticionRegistrada[];
  datos: FixtureTodoist & { tasks: any[]; doneToday: any[]; sections: any[] };
  rechazar(fn: ((p: PeticionRegistrada) => { estado: number; cuerpo: unknown } | null | undefined | false) | null): void;
  retener(fn: ((p: PeticionRegistrada) => Promise<void> | null | undefined) | null): void;
  cortar(fn: ((p: PeticionRegistrada) => boolean) | null): void;
  cerrar(): Promise<void>;
}

export function fixtureDeEjemplo(): { todoist: FixtureTodoist; token: string };
export function crearServidorFalso(o: { fixture: FixtureTodoist; token?: string; puerto?: number }): Promise<ServidorFalso>;
