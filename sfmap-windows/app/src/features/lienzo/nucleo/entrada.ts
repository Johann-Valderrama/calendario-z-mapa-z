import { esMac } from "../../plataforma";
import type { Punto } from "./geometria";


export interface Modificadores { ctrl: boolean; shift: boolean; alt: boolean; meta: boolean }

export type Dispositivo = "mouse" | "pen" | "touch";

export interface Muestra {
  pantalla: Punto;
  mundo: Punto;
  presion: number;
  inclinacion: Punto | null;
  tiempo: number;
}

export interface EventoPuntero extends Muestra {
  tipo: "pulsar" | "mover" | "soltar" | "cancelar";
  boton: number;
  botones: number;
  mods: Modificadores;
  dispositivo: Dispositivo;
  presionReal: boolean;
  idPuntero: number;
  muestras: Muestra[];
  original: PointerEvent | null;
}

export type ClaseRueda = "panear" | "zoom" | "pellizco";

export interface EventoRueda {
  clase: ClaseRueda;
  dx: number;
  dy: number;
  factor: number;
  pantalla: Punto;
  mundo: Punto;
  mods: Modificadores;
  original: WheelEvent | null;
}

export interface EventoTecla {
  tipo: "bajar" | "subir";
  tecla: string;
  codigo: string;
  mods: Modificadores;
  repetida: boolean;
  enCampo: boolean;
  original: KeyboardEvent | null;
}


export function normalizarPresion(cruda: number, botones: number, previa: number | null): number {
  if (botones === 0) return 0;
  const p = Number.isFinite(cruda) ? Math.max(0, Math.min(1, cruda)) : 0;
  if (p > 0) return p;
  return previa !== null && previa > 0 ? previa : 0.5;
}

export function normalizarInclinacion(dispositivo: string, tiltX: number | undefined, tiltY: number | undefined): Punto | null {
  if (dispositivo !== "pen") return null;
  const c = (v: number | undefined) => (Number.isFinite(v) ? Math.max(-1, Math.min(1, (v as number) / 60)) : 0);
  return { x: c(tiltX), y: c(tiltY) };
}

export const modificadores = (e: { ctrlKey: boolean; shiftKey: boolean; altKey: boolean; metaKey: boolean; getModifierState?(k: string): boolean }): Modificadores => {
  const altGr = e.getModifierState?.("AltGraph") === true;
  if (esMac()) return { ctrl: e.metaKey, shift: e.shiftKey, alt: e.altKey, meta: e.ctrlKey };
  return { ctrl: e.ctrlKey && !altGr, shift: e.shiftKey, alt: e.altKey && !altGr, meta: e.metaKey };
};


export function deltaEnPx(delta: number, modo: number, altoPagina: number): number {
  return modo === 1 ? delta * 16 : modo === 2 ? delta * altoPagina : delta;
}

export function clasificarRueda(ctrlKey: boolean, ctrlFisico: boolean, dy: number): ClaseRueda {
  if (!ctrlKey) return "panear";
  if (ctrlFisico) return "zoom";
  return Number.isInteger(dy) && Math.abs(dy) >= 50 ? "zoom" : "pellizco";
}

export function factorRueda(clase: ClaseRueda, dy: number): number {
  if (clase === "zoom") return Math.exp(Math.max(-50, Math.min(50, -dy)) * 0.005);
  if (clase === "pellizco") return Math.exp(-dy / 100);
  return 1;
}

export const deltaPellizcoMac = (dy: number): number => -100 * Math.log(1 - dy / 100);


export interface Combo { ctrl: boolean; shift: boolean; alt: boolean; tecla: string; todo: boolean }

const ALIAS: Record<string, string> = {
  space: " ", espacio: " ", esc: "escape", supr: "delete", del: "delete", retroceso: "backspace",
  intro: "enter", return: "enter", plus: "+", izquierda: "arrowleft", derecha: "arrowright",
  arriba: "arrowup", abajo: "arrowdown",
};

export function parsearCombo(s: string): Combo {
  if (s === "*") return { ctrl: false, shift: false, alt: false, tecla: "*", todo: true };
  const partes = s.split("+");
  let tecla = partes.pop() as string;
  if (tecla === "" && partes[partes.length - 1] === "") { partes.pop(); tecla = "+"; }
  const mods = partes.map((m) => m.trim().toLowerCase());
  const t = tecla.length === 1 ? tecla.toLowerCase() : tecla.trim().toLowerCase();
  return {
    ctrl: mods.includes("ctrl") || mods.includes("cmd"),
    shift: mods.includes("shift"),
    alt: mods.includes("alt"),
    tecla: ALIAS[t] ?? t,
    todo: false,
  };
}

export function teclaDeCodigo(code: string): string | null {
  if (/^Key[A-Z]$/.test(code)) return code.slice(3).toLowerCase();
  if (/^Digit[0-9]$/.test(code)) return code.slice(5);
  if (/^Numpad[0-9]$/.test(code)) return code.slice(6);
  const m: Record<string, string> = {
    BracketLeft: "[", BracketRight: "]", Equal: "=", Minus: "-", Slash: "/", Backslash: "\\",
    Comma: ",", Period: ".", Semicolon: ";", Quote: "'", Backquote: "`", Space: " ",
    NumpadAdd: "+", NumpadSubtract: "-",
  };
  return m[code] ?? null;
}

export const teclaNormal = (key: string) => (key.length === 1 ? key.toLowerCase() : key.toLowerCase());

export function casa(c: Combo, ev: EventoTecla, porCodigo: boolean): boolean {
  if (c.todo) return !porCodigo;
  if (c.ctrl !== ev.mods.ctrl || c.alt !== ev.mods.alt) return false;
  const t = porCodigo ? teclaDeCodigo(ev.codigo) : teclaNormal(ev.tecla);
  if (t === null) return false;
  if (c.shift !== ev.mods.shift) {
    if (!(porCodigo === false && !c.shift && ev.mods.shift && t === c.tecla && !/^[a-z0-9]$/.test(t) && t.length === 1)) return false;
  }
  return t === c.tecla;
}
