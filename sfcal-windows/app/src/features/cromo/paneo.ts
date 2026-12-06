import type { ModoVista } from "../app";

export const UMBRAL_DIA_PRECISO = 140;
export const UMBRAL_DIA_RUEDA = 180;
export const MS_ENTRE_PASOS = 180;
export const MS_SILENCIO_GESTO = 350;
export const UMBRAL_PERIODO_PRECISO = 55;
export const UMBRAL_PERIODO_RUEDA = 8;

export interface EventoRueda {
  dx: number;
  dy: number;
  preciso: boolean;
  t: number;
}

export interface Resultado {
  consumir: boolean;
  paso?: { tipo: "dia" | "periodo"; dir: 1 | -1 };
}

export interface Contexto {
  modo: ModoVista;
  activo: boolean;
}

const MODOS_DE_DIAS: readonly ModoVista[] = ["day", "fourDay", "week"];

export class Paneo {
  private acumulado = 0;
  private consumido = false;
  private ultimoEvento = -Infinity;
  private ultimoPaso = -Infinity;

  get acum(): number {
    return this.acumulado;
  }

  procesar(ev: EventoRueda, c: Contexto): Resultado {
    if (!c.activo) return { consumir: false };
    const dx = -ev.dx;
    const dy = -ev.dy;
    if (ev.t - this.ultimoEvento > MS_SILENCIO_GESTO) {
      this.acumulado = 0;
      this.consumido = false;
    }
    this.ultimoEvento = ev.t;
    if (!(Math.abs(dx) > Math.abs(dy) * 1.4 && Math.abs(dx) > 0.4)) return { consumir: false };
    if (c.modo === "tasks" || c.modo === "kanban") return { consumir: false };
    this.acumulado += dx;
    if (MODOS_DE_DIAS.includes(c.modo)) {
      const porDia = ev.preciso ? UMBRAL_DIA_PRECISO : UMBRAL_DIA_RUEDA;
      if (Math.abs(this.acumulado) >= porDia && ev.t - this.ultimoPaso > MS_ENTRE_PASOS) {
        const dir = this.acumulado < 0 ? 1 : -1;
        this.ultimoPaso = ev.t;
        this.acumulado += dir * porDia;
        this.acumulado = Math.max(Math.min(this.acumulado, porDia * 0.9), -porDia * 0.9);
        return { consumir: true, paso: { tipo: "dia", dir } };
      }
      return { consumir: true };
    }
    const umbral = ev.preciso ? UMBRAL_PERIODO_PRECISO : UMBRAL_PERIODO_RUEDA;
    if (!this.consumido && Math.abs(this.acumulado) > umbral) {
      this.consumido = true;
      return { consumir: true, paso: { tipo: "periodo", dir: this.acumulado < 0 ? 1 : -1 } };
    }
    return { consumir: true };
  }
}
