export type CodigoError =
  | "SIN_GOOGLE" | "SIN_TODOIST" | "CALENDARIO_NO_EXISTE" | "CALENDARIO_SOLO_LECTURA" | "AMBIGUO" | "FECHA_INVALIDA"
  | "RANGO_DEMASIADO_GRANDE" | "NO_ENCONTRADO" | "RECHAZO_REMOTO" | "CAMBIO_DESDE_LA_VISTA" | "PARAMETRO_DESCONOCIDO"
  | "PARAMETRO_INVALIDO" | "LIMITE_DE_PETICIONES" | "NO_PERMITIDO_EN_SERIE" | "MODO_PRUEBAS_BLOQUEA" | "ID_PENDIENTE" | "ERROR_INTERNO";

const QUE_HACER: Partial<Record<CodigoError, string>> = {
  SIN_GOOGLE: "Pídele a la persona que conecte Google desde el menú de Calendario Z; sin eso solo hay tareas.",
  SIN_TODOIST: "Pídele a la persona que pegue su token de Todoist en Calendario Z; no lo pidas por el chat.",
  CALENDARIO_NO_EXISTE: "Usa uno de los ids de detalles.calendarios (o llama a sfcal_estado).",
  CALENDARIO_SOLO_LECTURA: "Elige un calendario con escribible: true.",
  AMBIGUO: "No elijas tú: pregúntale a la persona cuál de detalles.candidatos.",
  RANGO_DEMASIADO_GRANDE: "Parte el rango en tramos de 62 días como máximo.",
  NO_ENCONTRADO: "Vuelve a listar; puede haberse borrado en Google o Todoist.",
  RECHAZO_REMOTO: "No reintentes igual; revisa el motivo.",
  LIMITE_DE_PETICIONES: "Espera detalles.reintentar_en_s segundos y repite con la MISMA clave.",
  NO_PERMITIDO_EN_SERIE: "Cambia la hora o el texto de la instancia; para otro calendario, crea un evento nuevo y borra la instancia.",
  MODO_PRUEBAS_BLOQUEA: "Usa el calendario 'Calendario Z pruebas' o un título que empiece por [sfcal-prueba].",
  ID_PENDIENTE: "Espera unos segundos, vuelve a listar y usa el id definitivo.",
  ERROR_INTERNO: "No cambies los argumentos ni reintentes en bucle; repite una vez con la misma clave y, si vuelve, dile a la persona que Calendario Z falló y dale el id_correlacion.",
};

export class ErrorApi extends Error {
  constructor(readonly codigo: CodigoError, mensaje: string, readonly queHacer?: string, readonly detalles?: Record<string, unknown>) {
    super(mensaje);
  }

  aJson(): { error: Record<string, unknown> } {
    return {
      error: {
        codigo: this.codigo, mensaje: this.message, que_hacer: this.queHacer ?? QUE_HACER[this.codigo] ?? "Corrige la llamada y repítela.",
        ...(this.detalles ? { detalles: this.detalles } : {}),
      },
    };
  }
}

export const invalido = (campo: string, recibido: unknown, esperado: string): ErrorApi =>
  new ErrorApi("PARAMETRO_INVALIDO", `${campo} no es válido.`, `${campo} debe ser ${esperado}; recibí ${JSON.stringify(recibido)}.`, { campo, esperado });

export const fechaInvalida = (campo: string, esperado: string): ErrorApi =>
  new ErrorApi("FECHA_INVALIDA", `${campo} no es una fecha válida.`, `Manda ${campo} como ${esperado}.`, { campo, esperado });
