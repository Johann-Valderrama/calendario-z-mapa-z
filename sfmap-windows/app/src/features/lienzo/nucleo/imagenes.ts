
export type EstadoImagen = "nuevo" | "cargando" | "listo" | "error";

interface Entrada { estado: EstadoImagen; bitmap: ImageBitmap | null; promesa: Promise<void> | null; motivo?: string }

export type Decodificador = (src: string) => Promise<ImageBitmap>;

const decodificarPorFetch: Decodificador = async (src) => {
  if (/^(\/|~|file:)/i.test(src)) throw new Error("ruta local no portable");
  const r = await fetch(src);
  if (!r.ok) throw new Error(`HTTP ${r.status}`);
  return createImageBitmap(await r.blob());
};

export class CacheImagenes {
  private m = new Map<string, Entrada>();

  constructor(public alListo: (() => void) | null = null, private decodificar: Decodificador = decodificarPorFetch) {}

  estado(src: string): EstadoImagen { return this.m.get(src)?.estado ?? "nuevo"; }
  motivo(src: string): string | undefined { return this.m.get(src)?.motivo; }

  obtener(src: string): ImageBitmap | null {
    const e = this.m.get(src);
    if (e) return e.bitmap;
    this.cargar(src);
    return null;
  }

  private cargar(src: string): Promise<void> {
    const ya = this.m.get(src);
    if (ya) return ya.promesa ?? Promise.resolve();
    const e: Entrada = { estado: "cargando", bitmap: null, promesa: null };
    this.m.set(src, e);
    e.promesa = this.decodificar(src).then(
      (b) => { e.estado = "listo"; e.bitmap = b; },
      (err: unknown) => { e.estado = "error"; e.motivo = err instanceof Error ? err.message : String(err); },
    ).finally(() => { e.promesa = null; this.alListo?.(); });
    return e.promesa;
  }

  async precargar(srcs: Iterable<string>): Promise<void> {
    await Promise.all([...new Set(srcs)].map((s) => this.cargar(s)));
  }

  liberar(src?: string): void {
    const borrar = src === undefined ? [...this.m.keys()] : [src];
    for (const k of borrar) { this.m.get(k)?.bitmap?.close(); this.m.delete(k); }
  }
}
