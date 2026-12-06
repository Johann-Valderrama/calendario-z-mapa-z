
export function pasoDeTecla(tecla: string): 1 | -1 | 0 {
  return tecla === "]" || tecla === "." ? 1 : tecla === "[" || tecla === "," ? -1 : 0;
}

export const TECLAS_TABLETA: readonly { combo: string; herramienta: string; prioridad: number; conLapiz: boolean }[] = [
  { combo: "Ctrl+P", herramienta: "pen", prioridad: 120, conLapiz: false },
  { combo: "Ctrl+M", herramienta: "highlighter", prioridad: 120, conLapiz: false },
  { combo: "Ctrl+E", herramienta: "eraser", prioridad: 710, conLapiz: true },
];

export const DE_TINTA: ReadonlySet<string> = new Set(["pen", "highlighter", "eraser"]);

export const NOMBRE_AVISO: Readonly<Record<string, string>> = { pen: "Lápiz", highlighter: "Marcador", eraser: "Goma" };
