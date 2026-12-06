import type { Rect } from "../lienzo";
import { abrirBacklog, abrirHechos, backlogAbierto, elegirVista, esVista, hechosAbiertos } from "./vistas";

export interface Control { id: string; caja: Rect }

const porWidget = new Map<string, Control[]>();

export function registrarControles(idWidget: string, controles: readonly Control[]): void {
  porWidget.set(idWidget, controles as Control[]);
}

export const controlesDe = (idWidget: string): readonly Control[] => porWidget.get(idWidget) ?? [];

export function controlEn(idWidget: string, p: { x: number; y: number }): Control | null {
  const c = (porWidget.get(idWidget) ?? []).find(({ caja }) => p.x >= caja.x && p.x <= caja.x + caja.width && p.y >= caja.y && p.y <= caja.y + caja.height);
  return c ?? null;
}

export function pulsarControl(id: string): void {
  if (esVista(id)) elegirVista(id);
  else if (id === "hechos") abrirHechos(!hechosAbiertos());
  else abrirBacklog(!backlogAbierto());
}
