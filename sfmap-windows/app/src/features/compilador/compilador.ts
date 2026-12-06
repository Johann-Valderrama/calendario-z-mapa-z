import { cuerpoRecompilar, leerRespuesta, mensajeResultado, regionesDe, type Region, type Resultado } from "./contrato";
import { traducirFallo, type Transporte } from "./transporte";

export interface PuertasCompilador {
  transporte: Transporte;
  esLocal(): boolean;
  soloLectura(): Promise<boolean>;
  tema(): string;
  decir(texto: string, error: boolean): void;
  reabrir(id: string): Promise<unknown>;
  ponerBoton(alRecompilar: (() => void) | null): void;
}

export async function recompilarRegion(paginaId: string, region: Region, tema: string, transporte: Transporte): Promise<Resultado> {
  let r;
  try { r = await transporte(paginaId, cuerpoRecompilar(region, tema)); } catch (e) { throw traducirFallo(e); }
  return leerRespuesta(r);
}

export class Compilador {
  regiones: Region[] = [];
  private pagina: string | null = null;

  constructor(private p: PuertasCompilador) {}

  alAbrir(paginaId: string | null, pageElements: unknown): void {
    this.pagina = paginaId;
    this.regiones = paginaId && !this.p.esLocal() ? regionesDe(pageElements) : [];
    this.p.ponerBoton(this.regiones.length ? () => void this.recompilar() : null);
  }

  async recompilar(): Promise<void> {
    const id = this.pagina;
    const r = this.regiones[0];
    if (!id || !r) return;
    if (await this.p.soloLectura()) { this.p.decir("solo lectura · no se recompiló", false); return; }
    this.p.decir(`recompilando ${r.id}…`, false);
    try {
      const res = await recompilarRegion(id, r, this.p.tema(), this.p.transporte);
      this.p.decir(mensajeResultado(res), false);
      await this.p.reabrir(id);
    } catch (e) {
      this.p.decir(`⚠︎ ${e instanceof Error ? e.message : String(e)}`, true);
    }
  }
}
