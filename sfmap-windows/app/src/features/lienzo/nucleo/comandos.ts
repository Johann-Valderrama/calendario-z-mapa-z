import { el, type Elemento, type Json } from "../../modelo";
import type { DeshacerDeFoco } from "./registro";


export interface Comando<S> {
  etiqueta: string;
  aplicar(s: S): S;
  revertir(s: S): S;
}

export function compuesto<S>(etiqueta: string, cmds: readonly Comando<S>[]): Comando<S> {
  const lista = cmds.slice();
  return {
    etiqueta,
    aplicar: (s) => lista.reduce((acc, c) => c.aplicar(acc), s),
    revertir: (s) => lista.reduceRight((acc, c) => c.revertir(acc), s),
  };
}

export interface Paso { etiqueta: string }

export class PilaComandos<S> {
  private atras: Comando<S>[] = [];
  private adelante: Comando<S>[] = [];
  private grupo: { etiqueta: string; cmds: Comando<S>[]; nivel: number } | null = null;

  constructor(readonly tope = 200) {}

  get puedeDeshacer() { return this.atras.length > 0; }
  get puedeRehacer() { return this.adelante.length > 0; }
  get etiquetaDeshacer(): string | undefined { return this.atras[this.atras.length - 1]?.etiqueta; }
  get etiquetaRehacer(): string | undefined { return this.adelante[this.adelante.length - 1]?.etiqueta; }
  get largo() { return this.atras.length; }

  registrar(cmd: Comando<S>): void {
    if (this.grupo) { this.grupo.cmds.push(cmd); return; }
    this.atras.push(cmd);
    if (this.atras.length > this.tope) this.atras.shift();
    this.adelante = [];
  }

  ejecutar(s: S, cmd: Comando<S>): S {
    const r = cmd.aplicar(s);
    this.registrar(cmd);
    return r;
  }

  abrirGrupo(etiqueta: string): void {
    if (this.grupo) { this.grupo.nivel++; return; }
    this.grupo = { etiqueta, cmds: [], nivel: 1 };
  }

  cerrarGrupo(): boolean {
    const g = this.grupo;
    if (!g) return false;
    if (--g.nivel > 0) return true;
    this.grupo = null;
    if (g.cmds.length === 0) return false;
    this.registrar(g.cmds.length === 1 ? { ...g.cmds[0], etiqueta: g.etiqueta } : compuesto(g.etiqueta, g.cmds));
    return true;
  }

  deshacer(s: S): { estado: S; etiqueta: string } | null {
    const c = this.atras.pop();
    if (!c) return null;
    this.adelante.push(c);
    return { estado: c.revertir(s), etiqueta: c.etiqueta };
  }

  rehacer(s: S): { estado: S; etiqueta: string } | null {
    const c = this.adelante.pop();
    if (!c) return null;
    this.atras.push(c);
    return { estado: c.aplicar(s), etiqueta: c.etiqueta };
  }

  limpiar(): void { this.atras = []; this.adelante = []; this.grupo = null; }
}


export interface Parche {
  agregados: Elemento[];
  antes: Elemento[];
  despues: Elemento[];
  quitados: Elemento[];
}

export const parcheVacio = (p: Parche) => p.agregados.length === 0 && p.antes.length === 0 && p.quitados.length === 0;

export function igualJson(a: Json | undefined, b: Json | undefined): boolean {
  if (a === b) return true;
  if (typeof a !== "object" || typeof b !== "object" || a === null || b === null) return false;
  if (Array.isArray(a) !== Array.isArray(b)) return false;
  if (Array.isArray(a)) {
    const bb = b as Json[];
    return a.length === bb.length && a.every((x, i) => igualJson(x, bb[i]));
  }
  const ka = Object.keys(a), bo = b as Record<string, Json>;
  if (ka.length !== Object.keys(bo).length) return false;
  return ka.every((k) => k in bo && igualJson((a as Record<string, Json>)[k], bo[k]));
}

export function diferencia(previo: readonly Elemento[], nuevo: readonly Elemento[]): Parche {
  const antesPorId = new Map<string, Elemento>();
  for (const e of previo) if (!antesPorId.has(el.id(e))) antesPorId.set(el.id(e), e);
  const ahora = new Set(nuevo.map((e) => el.id(e)));
  const p: Parche = { agregados: [], antes: [], despues: [], quitados: [] };
  for (const e of nuevo) {
    const viejo = antesPorId.get(el.id(e));
    if (!viejo) { p.agregados.push(e); continue; }
    if (viejo !== e && !igualJson(viejo, e)) { p.antes.push(viejo); p.despues.push(e); }
  }
  for (const e of previo) if (!ahora.has(el.id(e))) p.quitados.push(e);
  return p;
}

export function aplicarParche(els: readonly Elemento[], quitar: readonly Elemento[], poner: readonly Elemento[]): Elemento[] {
  const fuera = new Set(quitar.map((e) => el.id(e)));
  const pendientes = new Map<string, Elemento>();
  for (const e of poner) if (!pendientes.has(el.id(e))) pendientes.set(el.id(e), e);
  const out: Elemento[] = [];
  for (const e of els) {
    const id = el.id(e);
    if (fuera.has(id)) continue;
    const r = pendientes.get(id);
    if (r) { out.push(r); pendientes.delete(id); continue; }
    out.push(e);
  }
  out.push(...pendientes.values());
  return out;
}

export function comandoParche(etiqueta: string, p: Parche): Comando<Elemento[]> {
  return {
    etiqueta,
    aplicar: (els) => aplicarParche(els, p.quitados, [...p.despues, ...p.agregados]),
    revertir: (els) => aplicarParche(els, p.agregados, [...p.antes, ...p.quitados]),
  };
}

export function deshacerEnrutado(focos: readonly DeshacerDeFoco[], doc: DocumentoVivo, rehacer = false): string | null {
  const f = focos.find((x) => x.activo());
  if (f) { if (rehacer) f.rehacer(); else f.deshacer(); return null; }
  return rehacer ? doc.rehacer() : doc.deshacer();
}

export class DocumentoVivo {
  private els: Elemento[] = [];
  private indice = new Map<string, Elemento>();
  private gesto: Elemento[] | null = null;
  readonly historial: PilaComandos<Elemento[]>;
  alCambiar: ((persistente: boolean) => void) | null = null;

  constructor(tope = 200) {
    this.historial = new PilaComandos<Elemento[]>(tope);
  }

  get elementos(): readonly Elemento[] { return this.els; }
  porId(id: string): Elemento | undefined { return this.indice.get(id); }
  get gestoAbierto() { return this.gesto !== null; }

  private poner(els: Elemento[]): void {
    this.els = els;
    this.indice = new Map();
    for (const e of els) { const id = el.id(e); if (!this.indice.has(id)) this.indice.set(id, e); }
  }

  cargar(els: readonly Elemento[], recarga = false): void {
    this.poner(els.slice());
    if (!recarga) this.historial.limpiar();
    this.gesto = null;
  }

  get zSiguiente(): number {
    let m = 0;
    for (const e of this.els) m = Math.max(m, el.z(e));
    return m + 1;
  }

  editar(etiqueta: string, fn: (els: readonly Elemento[]) => Elemento[]): boolean {
    const previo = this.els;
    const nuevo = fn(previo);
    const p = diferencia(previo, nuevo);
    if (parcheVacio(p)) return false;
    this.poner(nuevo);
    if (!this.gesto) this.historial.registrar(comandoParche(etiqueta, p));
    this.alCambiar?.(true);
    return true;
  }

  ejecutar(cmd: Comando<Elemento[]>): void {
    this.poner(cmd.aplicar(this.els));
    if (!this.gesto) this.historial.registrar(cmd);
    this.alCambiar?.(true);
  }

  abrirGesto(): void {
    if (!this.gesto) this.gesto = this.els;
  }

  cerrarGesto(etiqueta: string): boolean {
    const previo = this.gesto;
    if (!previo) return false;
    this.gesto = null;
    const p = diferencia(previo, this.els);
    if (parcheVacio(p)) return false;
    this.historial.registrar(comandoParche(etiqueta, p));
    this.alCambiar?.(true);
    return true;
  }

  cancelarGesto(): void {
    const previo = this.gesto;
    if (!previo) return;
    this.gesto = null;
    this.poner(previo);
    this.alCambiar?.(false);
  }

  volatil(fn: (els: readonly Elemento[]) => Elemento[]): void {
    this.poner(fn(this.els));
    this.alCambiar?.(false);
  }

  deshacer(): string | null {
    if (this.gesto) this.cancelarGesto();
    const r = this.historial.deshacer(this.els);
    if (!r) return null;
    this.poner(r.estado);
    this.alCambiar?.(true);
    return r.etiqueta;
  }

  rehacer(): string | null {
    if (this.gesto) this.cancelarGesto();
    const r = this.historial.rehacer(this.els);
    if (!r) return null;
    this.poner(r.estado);
    this.alCambiar?.(true);
    return r.etiqueta;
  }
}
