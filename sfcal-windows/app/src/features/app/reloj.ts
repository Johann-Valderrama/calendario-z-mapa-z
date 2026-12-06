
let fija: number | null = null;

export function ahora(): Date {
  return fija === null ? new Date() : new Date(fija);
}

export function fijarReloj(instante: Date | null): void {
  fija = instante === null ? null : instante.getTime();
}

export function relojFijo(): boolean {
  return fija !== null;
}

const ISO_CON_ZONA = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(:\d{2}(\.\d{1,3})?)?(Z|[+-]\d{2}:\d{2})$/;

export function interpretarAhora(iso: string): Date {
  const d = new Date(iso);
  if (!ISO_CON_ZONA.test(iso) || Number.isNaN(d.getTime())) {
    throw new Error(
      `--ahora "${iso}" no es una fecha ISO 8601 con zona. Qué hacer: usa la forma 2026-12-09T10:30:00-05:00 ` +
        `(o terminada en Z). Mientras tanto la app usa el reloj real.`,
    );
  }
  return d;
}
