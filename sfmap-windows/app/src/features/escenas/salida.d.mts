export const ESCENAS: string[];
export function normalizar(linea: string): string;
export function salidaDe(texto: string, escena: string): string[] | null;
export function comparar(esperada: string[], obtenida: string[] | null): { igual: boolean; diferencias: string[] };
