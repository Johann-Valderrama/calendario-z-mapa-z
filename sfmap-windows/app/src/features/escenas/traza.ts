import { invoke } from "@tauri-apps/api/core";

export type Sumidero = (linea: string) => void;

const lineas: string[] = [];

const sumideroReal: Sumidero = (linea) => {
  lineas.push(linea);
  void invoke<void>("plugin:relanzar|stderr", { linea }).catch(() => undefined);
};

let sumidero: Sumidero = sumideroReal;

export function ponerSumidero(s: Sumidero | null): void { sumidero = s ?? sumideroReal; }
export const lineasTrazadas = (): readonly string[] => lineas;

export function traza(s: string): void { sumidero(`[sfmap] ${s}`); }

export class Cuenta {
  pasos = 0;
  fallos = 0;
  exigir(que: string, cierto: boolean): void {
    this.pasos += 1;
    if (!cierto) this.fallos += 1;
    traza(`${cierto ? "✔" : "✘"} ${que}`);
  }
  get bien(): number { return this.pasos - this.fallos; }
  cierre(nombre: string): string { return `${nombre} ${this.bien}/${this.pasos} pasos` + (this.fallos === 0 ? " · TODO VERDE" : ` · ${this.fallos} FALLOS`); }
}

export function dbl(n: number): string {
  if (!Number.isFinite(n)) return String(n);
  return Number.isInteger(n) ? `${n}.0` : String(n);
}

export const fijo = (n: number, d: number): string => n.toFixed(d);
