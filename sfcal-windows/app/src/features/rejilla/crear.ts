import { ahora, nuevoDraftEvent, type App, type DraftEvent } from "../app";
import { snap15 } from "../fechas";
import { GUTTER } from "./geometria";

export const DISTANCIA_MINIMA_ARRASTRE = 8;
export const MINUTOS_DOBLE_CLIC = 60;

export interface Fantasma {
  diaIdx: number;
  inicioMin: number;
  finMin: number;
}

function acotar(v: number, lo: number, hi: number): number {
  return Math.min(Math.max(v, lo), Math.max(lo, hi));
}

export function diaEnX(x: number, anchoCol: number, dias: number): number {
  return acotar(Math.trunc((x - GUTTER) / anchoCol), 0, dias - 1);
}

export function minutosEnY(y: number, hourHeight: number, lo: number): number {
  return snap15((y / hourHeight + lo) * 60);
}

export function fantasmaDobleClic(x: number, y: number, anchoCol: number, dias: number, hourHeight: number, lo: number): Fantasma | null {
  if (x < GUTTER) return null;
  const inicioMin = minutosEnY(y, hourHeight, lo);
  return { diaIdx: diaEnX(x, anchoCol, dias), inicioMin, finMin: inicioMin + MINUTOS_DOBLE_CLIC };
}

export function fantasmaArrastre(x0: number, y0: number, y1: number, anchoCol: number, dias: number, hourHeight: number, lo: number): Fantasma | null {
  if (x0 < GUTTER) return null;
  const m0 = minutosEnY(y0, hourHeight, lo);
  const m1 = minutosEnY(y1, hourHeight, lo);
  const inicioMin = Math.min(m0, m1);
  return { diaIdx: diaEnX(x0, anchoCol, dias), inicioMin, finMin: Math.max(Math.max(m0, m1), inicioMin + 15) };
}

export function borradorDeFantasma(f: Fantasma, dias: readonly Date[], calendarId: string): DraftEvent {
  const inicioDia = dias[f.diaIdx].getTime();
  return nuevoDraftEvent({
    start: new Date(inicioDia + f.inicioMin * 60_000),
    end: new Date(inicioDia + f.finMin * 60_000),
    calendarId,
  });
}

function dosDigitos(n: number): string {
  return n < 0 ? `-${-n}` : String(n).padStart(2, "0");
}

export function etiquetaMinutos(m: number): string {
  const n = Math.trunc(m);
  return `${dosDigitos(Math.trunc(n / 60))}:${dosDigitos(n % 60)}`;
}

export function borradorAhora(app: App): DraftEvent | null {
  const cal = app.tienda.defaultWritableCalendar();
  if (!cal) return null;
  const n = ahora();
  const minuto = app.fechas.componentes(n).minute;
  const inicio = new Date(n.getTime() + ((15 - (minuto % 15)) % 15) * 60_000);
  return nuevoDraftEvent({ start: inicio, end: new Date(inicio.getTime() + 3_600_000), calendarId: cal.id });
}

export function avisoSinCalendario(app: App): string {
  return app.tienda.accounts.length === 0
    ? "Para crear eventos, conecta tu Google: clic en «Sin cuentas», a la izquierda."
    : "Ningún calendario de tus cuentas permite crear eventos.";
}

export function registrarAtajosCrear(app: App): () => void {
  const accion = () => {
    const d = borradorAhora(app);
    if (d) app.estado.poner({ draft: d });
    else app.tienda.showBanner(avisoSinCalendario(app));
    return true;
  };
  const quitar = [
    app.atajos.registrar({ id: "crear:e", combo: "e", accion }),
    app.atajos.registrar({ id: "crear:ctrl-n", combo: "Ctrl+N", accion }),
  ];
  return () => quitar.forEach((q) => q());
}
