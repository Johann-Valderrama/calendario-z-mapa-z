export type { App, NombreRegion, OpcionesApp } from "./app";
export { crearApp, resumenApp } from "./app";
export { ahora, fijarReloj, interpretarAhora, relojFijo } from "./reloj";
export type { OperacionesFecha } from "./fechas";
export { addYears } from "./fechas";
export type { CambioEstado, CampoEstado, CamposLibres, DraftEvent, InfoModo, ModoVista, TaskDraft } from "./estado";
export {
  acotarHourHeight, EstadoApp, fontScaleDe, HOUR_HEIGHT_DEFECTO, HOUR_HEIGHT_MAX, HOUR_HEIGHT_MIN, infoModo, MODOS,
  nuevoDraftEvent, nuevoTaskDraft,
} from "./estado";
export type { Atajo, EntradaTecla } from "./atajos";
export { casa, desdeTeclado, esCampoDeTexto, parsearCombo, RegistroAtajos } from "./atajos";
export type { Plataforma } from "./plataforma";
export { ajenaPulsada, esMac, etiquetaTecla, forzarPlataforma, plataforma, principalPulsada, textoCombo } from "./plataforma";
export { medirBarra } from "./barra";
export type { Vista } from "./vistas";
export { RegistroVistas } from "./vistas";
export type { AlmacenTienda, CambiosSync, CampoTienda, EstadoCarga, Hito } from "./tienda";
export { Tienda } from "./tienda";
export type {
  CambiosEvento, NuevoEvento, OpcionesOptimista, OpcionesRemotoLocal, OperacionRemota, ProveedorEscrituras, RemotoEventos,
} from "./escrituras";
export { crearProveedorOptimista, crearRemotoLocal } from "./escrituras";
export type { FuenteTareas, InfoBloqueTarea, MapaInteracciones, TareasDelDia, TipoInteraccion } from "./ranuras";
export { Ranuras } from "./ranuras";
export type { AlmacenPreferencias } from "./preferencias";
export { PREFERENCIAS_POR_DEFECTO, ServicioPreferencias } from "./preferencias";
