import { NOMBRE_APP } from "../marca";

export type Especial = "acerca" | "descargar-lienzo" | "descargar-plantilla" | "salir";

export interface EntradaMenu {
  id: string;
  texto: string;
  combo?: string;
  rotulo?: string;
  especial?: Especial;
}
export interface GrupoMenu { id: string; titulo: string; entradas: Array<EntradaMenu | "---"> }

export const GRUPOS: readonly GrupoMenu[] = [
  {
    id: "archivo", titulo: "Archivo", entradas: [
      { id: "lienzo-nuevo", texto: "Lienzo nuevo", combo: "Ctrl+N" },
      { id: "carpeta-nueva", texto: "Carpeta nueva", combo: "Ctrl+Shift+N" },
      "---",
      { id: "guardar", texto: "Guardar ahora", combo: "Ctrl+S" },
      { id: "recargar", texto: "Recargar", combo: "Ctrl+R" },
      "---",
      { id: "importar", texto: "Importar .sfmap…", combo: "Ctrl+I" },
      { id: "descargar-lienzo", texto: "Descargar lienzo…", especial: "descargar-lienzo" },
      { id: "descargar-plantilla", texto: "Descargar plantilla…", especial: "descargar-plantilla" },
      "---",
      { id: "exportar-png", texto: "Exportar PNG…", combo: "Ctrl+E" },
      "---",
      { id: "salir", texto: `Salir de ${NOMBRE_APP}`, especial: "salir", rotulo: "Alt+F4" },
    ],
  },
  {
    id: "edicion", titulo: "Edición", entradas: [
      { id: "deshacer", texto: "Deshacer", combo: "Ctrl+Z" },
      { id: "rehacer", texto: "Rehacer", combo: "Ctrl+Shift+Z" },
      "---",
      { id: "cortar", texto: "Cortar", combo: "Ctrl+X" },
      { id: "copiar", texto: "Copiar", combo: "Ctrl+C" },
      { id: "pegar", texto: "Pegar", combo: "Ctrl+V" },
      { id: "seleccionar-todo", texto: "Seleccionar todo", combo: "Ctrl+A" },
      "---",
      { id: "al-frente", texto: "Traer al frente", combo: "Ctrl+Shift+]" },
      { id: "adelante", texto: "Una capa adelante", combo: "Ctrl+]" },
      { id: "atras", texto: "Una capa atrás", combo: "Ctrl+[" },
      { id: "al-fondo", texto: "Enviar al fondo", combo: "Ctrl+Shift+[" },
    ],
  },
  {
    id: "vista", titulo: "Vista", entradas: [
      { id: "tamano-real", texto: "Tamaño real", combo: "Ctrl+0" },
      { id: "encuadrar", texto: "Encuadrar", combo: "Shift+1" },
      "---",
      { id: "tema", texto: "Tema claro / oscuro", combo: "Ctrl+T" },
      { id: "lienzos", texto: "Lienzos", combo: "Ctrl+Shift+B" },
      { id: "lienzo-siguiente", texto: "Lienzo siguiente de la carpeta", combo: "Ctrl+PageDown" },
      { id: "lienzo-anterior", texto: "Lienzo anterior de la carpeta", combo: "Ctrl+PageUp" },
      "---",
      { id: "atajos", texto: "Atajos", combo: "Ctrl+/" },
    ],
  },
  {
    id: "app", titulo: NOMBRE_APP, entradas: [
      { id: "acerca", texto: `Acerca de ${NOMBRE_APP}`, especial: "acerca" },
      { id: "ajustes", texto: "Ajustes…", combo: "Ctrl+," },
    ],
  },
];

export const entradasDe = (): EntradaMenu[] => GRUPOS.flatMap((g) => g.entradas.filter((e): e is EntradaMenu => e !== "---"));
