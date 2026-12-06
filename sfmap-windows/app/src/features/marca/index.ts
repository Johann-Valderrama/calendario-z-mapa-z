declare const __MARCA_NOMBRE__: string | undefined;

export const NOMBRE_APP: string = typeof __MARCA_NOMBRE__ === "string" ? __MARCA_NOMBRE__ : "Mapa Z";
