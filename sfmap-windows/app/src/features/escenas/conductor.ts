import type { Lienzo, Punto } from "../lienzo";
import { esMac } from "../plataforma";

export interface Mods { ctrl?: boolean; shift?: boolean; alt?: boolean; meta?: boolean }

const ID_PUNTERO = 1;
let ultimoAbajo: { x: number; y: number } | null = null;

export const pulsadoEn = (): Punto | null => ultimoAbajo;

function cliente(v: Element, p: Punto): { clientX: number; clientY: number } {
  const r = v.getBoundingClientRect();
  return { clientX: r.left + p.x, clientY: r.top + p.y };
}

function puntero(tipo: string, destino: Element, c: { clientX: number; clientY: number }, mods: Mods, botones: number, presion?: number): void {
  destino.dispatchEvent(new PointerEvent(tipo, {
    bubbles: true, cancelable: true, composed: true, ...c,
    pointerId: ID_PUNTERO, pointerType: "mouse", isPrimary: true,
    button: tipo === "pointermove" ? -1 : 0, buttons: botones,
    pressure: presion ?? (botones ? 0.5 : 0),
    ctrlKey: !!mods.ctrl, shiftKey: !!mods.shift, altKey: !!mods.alt,
  }));
}

export function abajo(l: Lienzo, p: Punto, mods: Mods = {}, presion?: number): void {
  ultimoAbajo = { ...p };
  puntero("pointerdown", l.canvas, cliente(l.canvas, p), mods, 1, presion);
}

export function arrastre(l: Lienzo, p: Punto, mods: Mods = {}, presion?: number): void {
  puntero("pointermove", l.canvas, cliente(l.canvas, p), mods, 1, presion);
}

export function arriba(l: Lienzo, p: Punto, mods: Mods = {}): void {
  puntero("pointerup", l.canvas, cliente(l.canvas, p), mods, 0);
}

export function arrastrar(l: Lienzo, de: Punto, a: Punto, mods: Mods = {}): void {
  abajo(l, de, mods);
  for (let i = 1; i <= 5; i++) {
    const t = i / 5;
    arrastre(l, { x: de.x + (a.x - de.x) * t, y: de.y + (a.y - de.y) * t }, mods);
  }
  arriba(l, a, mods);
}

export function mover(l: Lienzo, p: Punto): void {
  puntero("pointermove", l.canvas, cliente(l.canvas, p), {}, 0);
}

export function clicLienzo(l: Lienzo, p: Punto): void {
  abajo(l, p);
  arriba(l, p);
}

export function clic(v: Element, p: Punto): void {
  const c = cliente(v, p);
  const destino = document.elementFromPoint(c.clientX, c.clientY) ?? v;
  puntero("pointerdown", destino, c, {}, 1);
  destino.dispatchEvent(new MouseEvent("mousedown", { bubbles: true, cancelable: true, ...c, button: 0, buttons: 1 }));
  puntero("pointerup", destino, c, {}, 0);
  destino.dispatchEvent(new MouseEvent("mouseup", { bubbles: true, cancelable: true, ...c, button: 0 }));
  destino.dispatchEvent(new MouseEvent("click", { bubbles: true, cancelable: true, ...c, button: 0, detail: 1 }));
}

export function centroDe(v: Element, dentro: Element): Punto {
  const r = v.getBoundingClientRect(), b = dentro.getBoundingClientRect();
  return { x: r.left - b.left + r.width / 2, y: r.top - b.top + r.height / 2 };
}

const codigoDe = (c: string): string =>
  /^[a-z]$/i.test(c) ? `Key${c.toUpperCase()}` : /^[0-9]$/.test(c) ? `Digit${c}` : c === " " ? "Space" : "";

function tecla(tipo: "keydown" | "keyup", key: string, code: string, mods: Mods, destino: EventTarget = window): KeyboardEvent {
  const e = new KeyboardEvent(tipo, { key, code, bubbles: true, cancelable: true, ctrlKey: !!mods.ctrl, metaKey: !!mods.meta, shiftKey: !!mods.shift, altKey: !!mods.alt });
  destino.dispatchEvent(e);
  return e;
}

export function teclear(texto: string): void {
  for (const c of texto) {
    const foco = document.activeElement as HTMLElement | null;
    const editable = foco && (foco.isContentEditable || foco instanceof HTMLTextAreaElement || foco instanceof HTMLInputElement);
    if (editable) {
      tecla("keydown", c, codigoDe(c), {}, foco);
      document.execCommand("insertText", false, c);
      tecla("keyup", c, codigoDe(c), {}, foco);
    } else {
      tecla("keydown", c, codigoDe(c), {});
      tecla("keyup", c, codigoDe(c), {});
    }
  }
}

export function teclaCon(key: string, mods: Mods = {}, code = codigoDe(key)): void {
  const orden = esMac() && mods.ctrl;
  const m: Mods = orden ? { ...mods, ctrl: false, meta: true } : mods;
  const [fisica, codigoFisico] = orden ? ["Meta", "MetaLeft"] : ["Control", "ControlLeft"];
  if (mods.ctrl) tecla("keydown", fisica, codigoFisico, m);
  tecla("keydown", key, code, m);
  tecla("keyup", key, code, m);
  if (mods.ctrl) tecla("keyup", fisica, codigoFisico, {});
}

export function rueda(l: Lienzo, dy: number, dx = 0, mods: Mods = {}): void {
  if (mods.ctrl) tecla("keydown", "Control", "ControlLeft", mods);
  const r = l.canvas.getBoundingClientRect();
  l.canvas.dispatchEvent(new WheelEvent("wheel", {
    bubbles: true, cancelable: true, clientX: r.left + r.width / 2, clientY: r.top + r.height / 2,
    deltaX: -dx, deltaY: -dy, deltaMode: 0, ctrlKey: !!mods.ctrl,
  }));
  if (mods.ctrl) tecla("keyup", "Control", "ControlLeft", {});
}

export const esperar = (s: number): Promise<void> => new Promise((r) => setTimeout(r, s * 1000));
