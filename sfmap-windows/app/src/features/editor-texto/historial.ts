import { PilaComandos, type Comando } from "../lienzo";


export interface EstadoTexto { valor: string; ini: number; fin: number }
export type ClaseCambio = "escribir" | "borrar" | "otro";

export const igualEstado = (a: EstadoTexto, b: EstadoTexto) => a.valor === b.valor && a.ini === b.ini && a.fin === b.fin;

export function claseDe(inputType: string, data: string | null): ClaseCambio {
  if (inputType === "insertText" && !(data ?? "").includes("\n")) return "escribir";
  if (inputType === "deleteContentBackward" || inputType === "deleteContentForward") return "borrar";
  return "otro";
}

const foto = (antes: EstadoTexto, despues: EstadoTexto): Comando<EstadoTexto> =>
  ({ etiqueta: "escribir", aplicar: () => despues, revertir: () => antes });

export class HistorialTexto {
  readonly pila = new PilaComandos<EstadoTexto>();
  private racha: ClaseCambio | null = null;

  constructor(public estado: EstadoTexto) {}

  cambio(despues: EstadoTexto, clase: ClaseCambio): void {
    const antes = this.estado;
    if (igualEstado(antes, despues)) return;
    if (clase === "otro" || clase !== this.racha) {
      this.terminarRacha();
      if (clase !== "otro") { this.pila.abrirGrupo("escribir"); this.racha = clase; }
    }
    this.pila.registrar(foto(antes, despues));
    this.estado = despues;
  }

  seleccion(s: EstadoTexto): void {
    if (igualEstado(s, this.estado)) return;
    if (s.valor !== this.estado.valor) return;
    this.terminarRacha();
    this.estado = s;
  }

  terminarRacha(): void {
    if (this.racha === null) return;
    this.racha = null;
    this.pila.cerrarGrupo();
  }

  deshacer(): EstadoTexto | null {
    this.terminarRacha();
    const r = this.pila.deshacer(this.estado);
    if (r) this.estado = r.estado;
    return r?.estado ?? null;
  }

  rehacer(): EstadoTexto | null {
    this.terminarRacha();
    const r = this.pila.rehacer(this.estado);
    if (r) this.estado = r.estado;
    return r?.estado ?? null;
  }
}
