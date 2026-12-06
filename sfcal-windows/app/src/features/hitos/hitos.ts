import { ahora, type App, type Hito, type ModoVista } from "../app";

export function diaDeReferencia(modo: ModoVista, foco: Date, hoy: Date): Date {
  return modo === "day" ? foco : hoy;
}

export function hitosDeLaBanda(app: App): Hito[] {
  return app.tienda.objetivos(diaDeReferencia(app.estado.mode, app.estado.focusDate, ahora()));
}

export function tinteDe(nivel: Hito["nivel"]): "gold" | "accent" {
  return nivel === "DÍA" ? "gold" : "accent";
}
