import { guardarCacheHtml, leerCacheHtml } from "../documentos";
import { el, type Elemento } from "../modelo";
import { ANCHO_LOGICO, CABECERA } from "./geometria";

export type OrigenPrevia = "disco" | "captura";

const decodificar = (png: Uint8Array) => createImageBitmap(new Blob([png as BlobPart], { type: "image/png" }));

export class VistasPrevias {
  private readonly imagenes = new Map<string, ImageBitmap>();
  private readonly lecturas = new Map<string, Promise<void>>();
  readonly origen = new Map<string, OrigenPrevia>();

  constructor(private readonly alCargar: () => void, private readonly leer = leerCacheHtml,
    private readonly guardar = guardarCacheHtml) {}

  imagen(ruta: string): ImageBitmap | undefined {
    const i = this.imagenes.get(ruta);
    if (!i) void this.leerDisco(ruta);
    return i;
  }

  esperar(rutas: Iterable<string>): Promise<unknown> {
    return Promise.all([...rutas].map((r) => this.leerDisco(r)));
  }

  private leerDisco(ruta: string): Promise<void> {
    let p = this.lecturas.get(ruta);
    if (!p) {
      p = this.leer(ruta).then(async (png) => {
        if (!png || this.imagenes.has(ruta)) return;
        this.imagenes.set(ruta, await decodificar(png));
        this.origen.set(ruta, "disco");
        this.alCargar();
      }).catch(() => undefined);
      this.lecturas.set(ruta, p);
    }
    return p;
  }

  async guardarCaptura(ruta: string, png: Uint8Array): Promise<void> {
    this.imagenes.set(ruta, await decodificar(png));
    this.origen.set(ruta, "captura");
    this.alCargar();
    await this.guardar(ruta, png);
  }
}

export function pintarPrevia(ctx: CanvasRenderingContext2D, e: Elemento, imagen: CanvasImageSource, reticula: string): void {
  const x = el.x(e), y = el.y(e), w = el.ancho(e), h = el.alto(e);
  const cab = w * CABECERA / ANCHO_LOGICO;
  ctx.save();
  ctx.drawImage(imagen, x, y + cab, w, Math.max(1, h - cab));
  ctx.strokeStyle = reticula;
  ctx.lineWidth = 2;
  ctx.setLineDash([]);
  ctx.strokeRect(x, y, w, h);
  ctx.restore();
}
