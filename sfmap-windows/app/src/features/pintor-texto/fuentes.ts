
const FAMILIAS: Record<string, string> = {
  montserrat: "Montserrat",
  "roboto-slab": "Roboto Slab",
  caveat: "Caveat",
  "jetbrains-mono": "JetBrains Mono",
  cormorant: "Cormorant Garamond",
};

const CON_CURSIVA = new Set(["montserrat", "cormorant"]);

export const MONTSERRAT_CURSIVA_COMO_ORIGINAL = true;
const RESPALDO_ORIGINAL = `"Helvetica Neue", Helvetica, Arial, sans-serif`;

export function fuenteCss(familia: string, peso: number, tamano: number, cursiva: boolean): string {
  if (cursiva && familia === "montserrat" && MONTSERRAT_CURSIVA_COMO_ORIGINAL) return `400 ${tamano}px ${RESPALDO_ORIGINAL}`;
  const fam = FAMILIAS[familia] ?? "Montserrat";
  const it = cursiva && CON_CURSIVA.has(familia);
  const w = Number.isFinite(peso) ? Math.min(1000, Math.max(1, peso)) : 500;
  return `${it ? "italic " : ""}${w} ${tamano}px "${fam}", sans-serif`;
}

const CARAS = [
  `500 16px "Montserrat"`, `italic 500 16px "Montserrat"`, `500 16px "Roboto Slab"`, `500 16px "Caveat"`,
  `500 16px "JetBrains Mono"`, `500 16px "Cormorant Garamond"`, `italic 500 16px "Cormorant Garamond"`,
];

export function precargarFuentes(): Promise<void> {
  if (typeof document === "undefined" || !document.fonts) return Promise.resolve();
  return Promise.all(CARAS.map((f) => document.fonts.load(f).then(
    (caras) => { if (caras.length === 0) console.warn(`[sfmap] falta la fuente ${f}`); },
    (err) => console.warn(`[sfmap] no cargo la fuente ${f}:`, err),
  ))).then(() => undefined);
}
