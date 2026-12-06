import type { CalAccount, SyncHealth } from "../modelo";

export type CodigoError =
  | "sin-red" | "sin-llave" | "llave-invalida" | "llave-web" | "etiqueta-invalida" | "etiqueta-existe" | "cancelado"
  | "tiempo" | "otra-cuenta" | "sin-permiso" | "empresa" | "sin-calendario" | "api-apagada" | "sin-refresh" | "google"
  | "disco" | "navegador" | "desconocido";

export interface ErrorConectar { codigo: CodigoError; detalle: string }

export type AccionError = "reintentar" | "reabrir-llave" | "reabrir-calendario" | "dar-permiso" | "guardar-de-nuevo";

export interface ErrorVista {
  codigo: CodigoError;
  texto: string;
  boton: { texto: string; accion: AccionError } | null;
}

export function aErrorConectar(e: unknown): ErrorConectar {
  if (e && typeof e === "object" && typeof (e as ErrorConectar).codigo === "string") {
    const x = e as ErrorConectar;
    return { codigo: x.codigo, detalle: String(x.detalle ?? "") };
  }
  return { codigo: "desconocido", detalle: e instanceof Error ? e.message : String(e) };
}

const conDetalle = (t: string, d: string) => (d ? `${t} (${d})` : t);

export function vistaDeError(e: ErrorConectar): ErrorVista | null {
  const v = (texto: string, boton: ErrorVista["boton"] = null): ErrorVista => ({ codigo: e.codigo, texto, boton });
  const otraVez = { texto: "Volver a intentar", accion: "dar-permiso" as const };
  const otraLlave = { texto: "Crear otra llave", accion: "reabrir-llave" as const };
  switch (e.codigo) {
    case "cancelado": return null;
    case "sin-red": return v("No hay conexión a internet. Revisa tu red y vuelve a intentar.", { texto: "Reintentar", accion: "reintentar" });
    case "otra-cuenta": return v("Iniciaste con otra cuenta: usa la misma con la que creaste la llave.", otraVez);
    case "sin-llave": return v("Google ya no te muestra la llave: crea otra.", otraLlave);
    case "llave-invalida": return v("Ese archivo no es una llave que sirva: crea otra.", otraLlave);
    case "llave-web": return v("Esa llave es de otro tipo: crea otra y elige «App de escritorio».", otraLlave);
    case "api-apagada": return v("Falta activar el calendario.", { texto: "Activar el calendario", accion: "reabrir-calendario" });
    case "empresa": return v("Tu empresa no lo permite: usa tu Gmail personal.");
    case "sin-permiso": return v("No diste el permiso en Google.", otraVez);
    case "sin-calendario": return v("No quedó marcado el permiso del calendario: vuelve a intentar y déjalo marcado.", otraVez);
    case "sin-refresh": return v("Google no dio el permiso completo. Vuelve a intentar.", otraVez);
    case "tiempo": return v("Google no respondió en 5 minutos.", otraVez);
    case "etiqueta-invalida": return v("Usa solo letras sin tilde, números o guiones, sin espacios (hasta 32).");
    case "etiqueta-existe": return v("Ya hay una cuenta con ese nombre: elige otro.");
    case "navegador": return v(conDetalle("No pude abrir el navegador.", e.detalle), { texto: "Reintentar", accion: "reintentar" });
    case "disco": return v(conDetalle("No pude guardar el permiso en este equipo.", e.detalle), { texto: "Reintentar", accion: "guardar-de-nuevo" });
    case "google": return v(conDetalle("Google respondió con un error.", e.detalle), otraVez);
    default: return v(conDetalle("Algo falló.", e.detalle), { texto: "Reintentar", accion: "reintentar" });
  }
}

const ETIQUETA = /^[a-z0-9_-]{1,32}$/;

export function normalizarEtiqueta(t: string): string {
  return t.normalize("NFD").replace(/[̀-ͯ]/g, "").trim().toLowerCase().replace(/\s+/g, "-");
}

export function etiquetaValida(e: string): boolean {
  return ETIQUETA.test(e);
}

export function etiquetaInicial(cuentas: readonly CalAccount[], reconectar?: string): string | null {
  if (reconectar) return reconectar;
  return cuentas.length === 0 ? "personal" : null;
}

export function etiquetaConErrorDeAuth(health: SyncHealth, cuentas: readonly CalAccount[]): string | null {
  if (health.estado !== "error") return null;
  for (const m of health.mensaje.matchAll(/refresh (\S+) fallo \(HTTP (\d{3})\)/g)) {
    if (["400", "401", "403"].includes(m[2]) && cuentas.some((c) => c.id === m[1])) return m[1];
  }
  return null;
}
