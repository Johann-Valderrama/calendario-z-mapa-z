export type { Json, JsonObjeto } from "./json";
export { num } from "./json";
export * from "./tipos";
export {
  SCHEMA_VERSION, VERSION_ENVOLTORIO, LIMITE_BYTES, LIMITE_ELEMENTOS, LIMITE_IMAGEN_BYTES,
  ENTEROS_ELEMENTO, formaColor,
} from "./reglas";
export { validarEnvoltorio, revisarImagen, type OpcionesValidar, type Resultado } from "./validar";
export {
  parse, serialize, importar, exportar, sanear, documentoNuevo, elementos, conElementos,
  reemplazarElemento, ErrorSfmap, type Importado,
} from "./archivo";
export * as el from "./elemento";
export * as crear from "./crear";
export type { Medidor } from "./crear";
