import { caja, type AjustePintado, type CapaElemento } from "../lienzo";
import { el, num, type Elemento } from "../modelo";

export const DURACION_MS = 450;
export const RECORRIDO = 46;

export const GESTOS = ["aparecer", "subir", "bajar", "izq", "der", "crecer", "trazar"] as const;
export type Gesto = (typeof GESTOS)[number];

const escenaDe = (e: Elemento) => {
  const s = e.escena;
  return s !== null && typeof s === "object" && !Array.isArray(s) ? s : undefined;
};

export function orden(e: Elemento): number {
  const n = num(escenaDe(e)?.orden);
  if (n === undefined || !Number.isFinite(n)) return 0;
  return Math.max(0, Math.trunc(n));
}

export function gesto(e: Elemento): Gesto {
  const g = escenaDe(e)?.gesto;
  return typeof g === "string" && (GESTOS as readonly string[]).includes(g) ? (g as Gesto) : "aparecer";
}

export const tope = (els: readonly Elemento[]): number => els.reduce((m, e) => Math.max(m, orden(e)), 0);

export function suave(t: number): number {
  const x = Math.max(0, Math.min(1, t));
  return 1 - Math.pow(1 - x, 3);
}

export class Estado {
  private _activo = false;
  private _paso = 0;
  private _tope = 0;
  private t0 = 0;
  private reloj = 0;
  alRepintar: (() => void) | null = null;

  constructor(
    private ahora: () => number = () => performance.now(),
    private pedirCuadro: (f: () => void) => number = (f) => requestAnimationFrame(f),
    private cancelarCuadro: (id: number) => void = (id) => cancelAnimationFrame(id),
  ) {}

  get activo(): boolean { return this._activo; }
  get paso(): number { return this._paso; }
  get tope(): number { return this._tope; }
  get animando(): boolean { return this._activo && this.progreso < 1; }

  get progreso(): number {
    if (!(this.t0 > 0)) return 1;
    return Math.max(0, Math.min(1, (this.ahora() - this.t0) / DURACION_MS));
  }

  entrar(t: number): void {
    this._tope = Math.max(0, t);
    this._activo = true;
    this._paso = 0;
    this.t0 = 0;
    this.alRepintar?.();
  }

  salir(): void {
    this._activo = false;
    this._paso = 0;
    this.t0 = 0;
    this.pararReloj();
    this.alRepintar?.();
  }

  avanzar(): boolean {
    if (!this._activo || this._paso >= this._tope) return false;
    this._paso += 1;
    this.arrancarReloj();
    return true;
  }

  retroceder(): boolean {
    if (!this._activo || this._paso <= 0) return false;
    this._paso -= 1;
    this.t0 = 0;
    this.pararReloj();
    this.alRepintar?.();
    return true;
  }

  revelarTodo(): void {
    if (!this._activo) return;
    this._paso = this._tope;
    this.t0 = 0;
    this.pararReloj();
    this.alRepintar?.();
  }

  private pararReloj(): void {
    if (this.reloj) this.cancelarCuadro(this.reloj);
    this.reloj = 0;
  }

  private arrancarReloj(): void {
    this.pararReloj();
    this.t0 = this.ahora();
    const latir = () => {
      this.reloj = 0;
      this.alRepintar?.();
      if (this.progreso < 1) this.reloj = this.pedirCuadro(latir);
    };
    this.reloj = this.pedirCuadro(latir);
    this.alRepintar?.();
  }
}

export function ajusteEscena(e: Elemento, st: Estado, capa?: CapaElemento): AjustePintado | null {
  if (!st.activo) return null;
  const tipo = el.tipo(e);
  if ((tipo === "frame" || tipo === "connector") && capa !== "contenido") return null;
  const n = orden(e);
  if (n === 0 || n < st.paso) return null;
  if (n > st.paso) return { ocultar: true };

  const p = suave(st.progreso);
  const g = gesto(e);
  const r = caja(e);
  const d = RECORRIDO * (1 - p);
  switch (g) {
    case "aparecer": return { capa: p };
    case "subir": return { capa: p, desplazar: { x: 0, y: d } };
    case "bajar": return { capa: p, desplazar: { x: 0, y: -d } };
    case "izq": return { capa: p, desplazar: { x: -d, y: 0 } };
    case "der": return { capa: p, desplazar: { x: d, y: 0 } };
    case "crecer": return { capa: p, escala: 0.9 + 0.1 * p };
    case "trazar": return { capa: 1, recorte: { x: r.x - 40, y: r.y - 60, width: (r.width + 80) * p, height: r.height + 120 } };
  }
}
