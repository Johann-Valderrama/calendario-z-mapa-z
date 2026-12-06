export interface Lectura<T> {
  valor?: T;
  alDia?: Date;
  fallo?: string;
}

export const lecturaVacia = <T>(): Lectura<T> => ({});

export interface TareaDia {
  id: string;
  contenido: string;
  prioridad: number;
  dia: string | null;
  hora: string | null;
  frente: string | null;
  frenteId: string | null;
  etiquetas: string[];
  estado: string | null;
}

export interface EstadoHabitos {
  marcas: Record<string, "hecho" | "fallado">;
  escritoEn: Date | null;
}

export interface MarcaGoogle { date?: string | null; dateTime?: string | null }

export interface EventoGoogle {
  id: string;
  etag?: string | null;
  status?: string | null;
  summary?: string | null;
  description?: string | null;
  location?: string | null;
  start?: MarcaGoogle | null;
  end?: MarcaGoogle | null;
  recurringEventId?: string | null;
  updated?: string | null;
}

export interface CalendarioCrudo {
  valor: { calendarioId: string; cuenta: string; evento: EventoGoogle }[] | null;
  calendarios: { id: string; cuenta: string; resumen: string; colorFondo: string; colorTexto: string; rol: string; primario: boolean }[];
  fallo: string | null;
}

export interface TareaCruda {
  id: string;
  content: string;
  priority?: number | null;
  project_id?: string | null;
  due?: { date?: string | null; datetime?: string | null } | null;
  labels?: string[] | null;
  section_id?: string | null;
}

export interface TareasCrudas {
  valor: TareaCruda[] | null;
  proyectos: Record<string, string>;
  secciones: Record<string, string>;
  fallo: string | null;
}

export interface CompletadasCrudas {
  valor: Record<string, unknown>[] | null;
  fallo: string | null;
}

export interface ArchivoSfcal {
  ruta: string;
  estado: "ok" | "ausente" | "ilegible";
  texto: string | null;
  mtimeMs: number | null;
}

export interface Servicio {
  calendario(desde: string, hasta: string): Promise<CalendarioCrudo>;
  tareas(): Promise<TareasCrudas>;
  completadas(desde: string, hasta: string): Promise<CompletadasCrudas>;
  cerrarTarea(id: string): Promise<string | null>;
  archivo(nombre: "habitos" | "filtro"): Promise<ArchivoSfcal>;
  cuentas(): Promise<{ cuentas: string[]; ocultos: number }>;
}
