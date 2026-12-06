import type { Punto, Rect } from "../lienzo";
import { el, num, type Elemento } from "../modelo";


export const PASO = 0.17;
export const DURACION = [0.5, 0.5, 0.5, 0.9, 0.5] as const;
export const NOMBRES = ["ENTRADA", "HACER", "MEDIR", "COMPARAR", "ENTREGAR"] as const;
export const SUBTITULOS = ["la tarea", "actuador", "sensor", "¿qué tan lejos?", "el mundo"] as const;

export interface Vivo {
  referencia: number;
  resultado: number;
  vueltas: number;
  seg: number;
  t: number;
  corriendo: boolean;
  terminado: boolean;
  regreso: boolean;
  veredicto: string;
  caliente: number;
}

export const nuevoVivo = (referencia = 0.78): Vivo => ({
  referencia, resultado: 0.12, vueltas: 0, seg: -1, t: 0, corriendo: false, terminado: false, regreso: true,
  veredicto: "", caliente: -1,
});

export const error = (v: Vivo): number => Math.max(0, v.referencia - v.resultado);

export function arrancar(v: Vivo): void {
  Object.assign(v, { resultado: 0.12, vueltas: 0, seg: 0, t: 0, corriendo: true, terminado: false, veredicto: "", caliente: 0 });
}

export function reiniciar(v: Vivo): void {
  Object.assign(v, { resultado: 0.12, vueltas: 0, seg: -1, t: 0, corriendo: false, terminado: false, veredicto: "", caliente: -1 });
}

export function avanzar(v: Vivo, dt: number): void {
  if (!v.corriendo || v.seg < 0 || v.seg >= DURACION.length) return;
  v.t += dt / DURACION[v.seg];
  if (v.t < 1) return;
  v.t = 0;
  switch (v.seg) {
    case 0: case 3:
      v.resultado = Math.min(1, v.resultado + PASO); v.vueltas += 1;
      v.seg = 1; v.caliente = 1;
      break;
    case 1: v.seg = 2; v.caliente = 2; break;
    case 2:
      v.caliente = 3;
      v.seg = error(v) > 0.005 && v.regreso ? 3 : 4;
      break;
    default:
      v.caliente = 4;
      v.corriendo = false; v.terminado = true;
      v.veredicto = error(v) > 0.005 ? "ENTREGÓ SIN LLEGAR" : "LLEGÓ";
  }
}


const mecanismo = (e: Elemento) => (e.mecanismo && typeof e.mecanismo === "object" && !Array.isArray(e.mecanismo) ? e.mecanismo : null);
export const esMecanismo = (e: Elemento): boolean => e.mecanismo !== undefined && e.mecanismo !== null;
export const tipoMecanismo = (e: Elemento): string => {
  const m = mecanismo(e);
  return m && typeof m.tipo === "string" ? m.tipo : "engranes";
};
export const esLazo = (e: Elemento): boolean => esMecanismo(e) && tipoMecanismo(e) === "lazo";
export const inicial = (e: Elemento): number => Math.max(0, Math.min(1, num(mecanismo(e)?.valor) ?? 0.35));

export const k = (e: Elemento): number => Math.max(1, Math.min(3, el.alto(e) / 420));

export function zonaGrafo(e: Elemento): Rect {
  return { x: el.x(e) + 24, y: el.y(e) + 22, width: el.ancho(e) * 0.64 - 24, height: el.alto(e) - 22 - 26 - 22 - 26 - 44 * k(e) };
}

export function zonaRiel(e: Elemento): Rect {
  const g = zonaGrafo(e);
  return { x: el.x(e) + el.ancho(e) * 0.70, y: g.y + 8, width: el.ancho(e) * 0.07, height: g.height - 16 };
}

export function radio(e: Elemento): number {
  const g = zonaGrafo(e);
  return Math.min(g.height * 0.22, g.width / 12);
}

export function centros(e: Elemento): Punto[] {
  const g = zonaGrafo(e), r = radio(e);
  const x0 = g.x + r + 10, x1 = g.x + g.width - r - 10;
  const cy = g.y + g.height * 0.42;
  return [0, 1, 2, 3, 4].map((i) => ({ x: x0 + ((x1 - x0) * i) / 4, y: cy }));
}

export function curvaRegreso(e: Elemento): { ini: Punto; fin: Punto; ctrl: Punto } {
  const c = centros(e), r = radio(e);
  const ini = { x: c[3].x, y: c[3].y + r }, fin = { x: c[1].x, y: c[1].y + r };
  return { ini, fin, ctrl: { x: (ini.x + fin.x) / 2, y: ini.y + r * 2.2 } };
}

const lerp = (a: Punto, b: Punto, t: number): Punto => ({ x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t });

export function puntoPulso(e: Elemento, seg: number, t: number): Punto {
  const c = centros(e), r = radio(e);
  const tramo = (i: number, j: number) => lerp({ x: c[i].x + r, y: c[i].y }, { x: c[j].x - r, y: c[j].y }, t);
  switch (seg) {
    case 0: return tramo(0, 1);
    case 1: return tramo(1, 2);
    case 2: return tramo(2, 3);
    case 4: return tramo(3, 4);
    default: {
      const { ini: p, fin: q, ctrl } = curvaRegreso(e);
      const u = 1 - t;
      return { x: u * u * p.x + 2 * u * t * ctrl.x + t * t * q.x, y: u * u * p.y + 2 * u * t * ctrl.y + t * t * q.y };
    }
  }
}

export function zonaCorrer(e: Elemento): Rect {
  const margen = Math.min(40, el.ancho(e) * 0.08), s = k(e);
  return { x: el.x(e) + margen, y: el.y(e) + el.alto(e) - 26 - 22 - 14 - 44 * s, width: 180 * s, height: 44 * s };
}
export function zonaRegreso(e: Elemento): Rect {
  const c = zonaCorrer(e), s = k(e);
  return { x: c.x + c.width + 14 * s, y: c.y, width: 250 * s, height: 44 * s };
}
export function zonaReiniciar(e: Elemento): Rect {
  const c = zonaRegreso(e), s = k(e);
  return { x: c.x + c.width + 14 * s, y: c.y, width: 130 * s, height: 44 * s };
}
