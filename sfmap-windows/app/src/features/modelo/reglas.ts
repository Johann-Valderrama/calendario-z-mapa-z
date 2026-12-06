
export const VERSION_ENVOLTORIO = 1;
export const SCHEMA_VERSION = 4;

export const LIMITE_BYTES = 128 * 1024 * 1024;
export const LIMITE_ELEMENTOS = 20000;
export const LIMITE_IMAGEN_BYTES = 32 * 1024 * 1024;
export const ZOOM_MIN = 0.01;
export const ZOOM_MAX = 32;

export const ENTEROS_ELEMENTO = ["version"] as const;

export const GEOMETRIA = ["x", "y", "width", "height", "rotation"] as const;

export type FormaColor = "cadena" | "objeto";
export const formaColor = (tipo: string): FormaColor => (tipo === "ink" ? "cadena" : "objeto");

export const CLAVES_SANEADAS = ["origin", "gen", "gsig", "mano", "regions"] as const;
export const PREFIJOS_LINK = ["https://", "http://", "node:"] as const;
