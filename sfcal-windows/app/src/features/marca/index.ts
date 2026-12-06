declare const __MARCA_NOMBRE__: string | undefined;

export const NOMBRE_APP: string = typeof __MARCA_NOMBRE__ === "string" ? __MARCA_NOMBRE__ : "Calendario Z";

declare const __MARCA_CARPETA__: string | undefined;

export const CARPETA_DATOS: string = typeof __MARCA_CARPETA__ === "string" ? __MARCA_CARPETA__ : "calendario-z";

export { carpetaDeDatos, rutaDeDatos, rutaVisible } from "./ruta-datos";
