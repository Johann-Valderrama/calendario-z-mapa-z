import { esMac } from "./plataforma";

export interface EntradaTecla {
  tecla: string;
  codigo: string;
  ctrl: boolean;
  shift: boolean;
  alt: boolean;
  meta: boolean;
  repetida: boolean;
  enCampo: boolean;
}

export interface Atajo {
  id: string;
  combo: string | readonly string[];
  accion(ev: EntradaTecla): boolean | void;
  enCampos?: boolean;
  cuando?(): boolean;
}

interface Combo {
  ctrl: boolean;
  shift: boolean;
  alt: boolean;
  tecla: string;
}

const ALIAS: Record<string, string> = {
  esc: "escape", supr: "delete", del: "delete", retroceso: "backspace", intro: "enter", return: "enter",
  plus: "+", izquierda: "arrowleft", derecha: "arrowright", arriba: "arrowup", abajo: "arrowdown",
};

export function parsearCombo(s: string): Combo {
  const partes = s.split("+");
  let tecla = partes.pop() as string;
  if (tecla === "" && partes[partes.length - 1] === "") {
    partes.pop();
    tecla = "+";
  }
  const mods = partes.map((m) => m.trim().toLowerCase());
  const t = tecla.length === 1 ? tecla.toLowerCase() : tecla.trim().toLowerCase();
  return {
    ctrl: mods.includes("ctrl") || mods.includes("cmd"),
    shift: mods.includes("shift"),
    alt: mods.includes("alt"),
    tecla: ALIAS[t] ?? t,
  };
}

export function teclaDeCodigo(code: string): string | null {
  if (/^Key[A-Z]$/.test(code)) return code.slice(3).toLowerCase();
  if (/^Digit[0-9]$/.test(code)) return code.slice(5);
  if (/^Numpad[0-9]$/.test(code)) return code.slice(6);
  const m: Record<string, string> = { Equal: "=", Minus: "-", NumpadAdd: "+", NumpadSubtract: "-" };
  return m[code] ?? null;
}

export function casa(c: Combo, ev: EntradaTecla, porCodigo: boolean): boolean {
  if (ev.meta || c.ctrl !== ev.ctrl || c.alt !== ev.alt) return false;
  const t = porCodigo ? teclaDeCodigo(ev.codigo) : ev.tecla.toLowerCase();
  if (t === null) return false;
  if (c.shift !== ev.shift) {
    const simboloConShift = !porCodigo && !c.shift && ev.shift && t === c.tecla && t.length === 1 && !/^[a-z0-9]$/.test(t);
    if (!simboloConShift) return false;
  }
  return t === c.tecla;
}

interface Entrada {
  atajo: Atajo;
  combos: Combo[];
}

export class RegistroAtajos {
  private entradas: Entrada[] = [];

  registrar(atajo: Atajo): () => void {
    const lista = typeof atajo.combo === "string" ? [atajo.combo] : atajo.combo;
    const e: Entrada = { atajo, combos: lista.map(parsearCombo) };
    this.entradas.push(e);
    return () => {
      this.entradas = this.entradas.filter((x) => x !== e);
    };
  }

  manejar(ev: EntradaTecla): boolean {
    const candidatos = [...this.entradas]
      .reverse()
      .filter((e) => (!ev.enCampo || e.atajo.enCampos) && (!e.atajo.cuando || e.atajo.cuando()));
    for (const porCodigo of [false, true]) {
      for (const e of candidatos) {
        if (!e.combos.some((c) => casa(c, ev, porCodigo))) continue;
        if (e.atajo.accion(ev) !== false) return true;
      }
    }
    return false;
  }

  ejecutar(id: string, enCampo = false): boolean {
    const ev: EntradaTecla = { tecla: "", codigo: "", ctrl: false, shift: false, alt: false, meta: false, repetida: false, enCampo };
    for (const e of [...this.entradas].reverse()) {
      if (e.atajo.id !== id || (enCampo && !e.atajo.enCampos) || (e.atajo.cuando && !e.atajo.cuando())) continue;
      if (e.atajo.accion(ev) !== false) return true;
    }
    return false;
  }

  ids(): string[] {
    return this.entradas.map((e) => e.atajo.id);
  }
}

export function esCampoDeTexto(el: Element | null): boolean {
  if (!el) return false;
  if ((el as HTMLElement).isContentEditable) return true;
  const tag = el.tagName.toLowerCase();
  if (tag === "textarea" || tag === "select") return true;
  if (tag !== "input") return false;
  const tipo = ((el as HTMLInputElement).type || "text").toLowerCase();
  return !["checkbox", "radio", "button", "submit", "reset", "range", "color", "file", "image"].includes(tipo);
}

export function desdeTeclado(e: KeyboardEvent): EntradaTecla {
  if (esMac()) {
    return {
      tecla: e.key, codigo: e.code, ctrl: e.metaKey, shift: e.shiftKey, alt: e.altKey, meta: e.ctrlKey,
      repetida: e.repeat, enCampo: esCampoDeTexto(document.activeElement),
    };
  }
  const altGr = e.getModifierState?.("AltGraph") === true;
  return {
    tecla: e.key,
    codigo: e.code,
    ctrl: e.ctrlKey && !altGr,
    shift: e.shiftKey,
    alt: e.altKey && !altGr,
    meta: e.metaKey,
    repetida: e.repeat,
    enCampo: esCampoDeTexto(document.activeElement),
  };
}

export function instalarTeclado(destino: Window, registro: RegistroAtajos): () => void {
  const fn = (e: KeyboardEvent) => {
    if (e.isComposing) return;
    if (registro.manejar(desdeTeclado(e))) {
      e.preventDefault();
      e.stopPropagation();
    }
  };
  destino.addEventListener("keydown", fn);
  return () => destino.removeEventListener("keydown", fn);
}
