import { clampEscalaUI } from "../barra-contextual";
import { clasificarRueda, deltaEnPx, deltaPellizcoMac, factorRueda } from "../lienzo";

export const PASO_TECLADO = 1.1;
export const CLAVE_ESCALA = "escalaUI";

export const PIEZAS_CROMO = [
  '[data-testid="rail"]',
  '[data-testid="rail-desplegable"]',
  '[data-testid="header-banda"]',
  '[data-testid="lateral"]',
  '[data-testid="estado"]',
  ".sfm-placa",
  '[data-testid="barra-contextual"]',
  '[data-testid="ajustes-engrane"]',
  '[data-testid="menu-app-boton"]',
] as const;

const SELECTOR_CROMO = PIEZAS_CROMO.join(",");

export const sobreCromo = (n: Element | null | undefined): boolean => !!n?.closest(SELECTOR_CROMO);

export interface RuedaCromo { ctrlKey: boolean; metaKey: boolean; deltaY: number; deltaMode: number }

export function factorDeRueda(w: RuedaCromo, ctrlFisico: boolean, mac: boolean, altoPagina: number): number | null {
  const cmd = mac ? w.metaKey || w.ctrlKey : w.ctrlKey;
  if (!cmd) return null;
  const dy = deltaEnPx(w.deltaY, w.deltaMode, altoPagina);
  const clase = clasificarRueda(cmd, mac ? w.metaKey : ctrlFisico, dy);
  return factorRueda(clase, mac && clase === "pellizco" ? deltaPellizcoMac(dy) : dy);
}

export type Orden = { factor: number } | { reiniciar: true };

export function ordenDeTecla(key: string, cmd: boolean): Orden | null {
  if (!cmd) return null;
  if (key === "=" || key === "+") return { factor: PASO_TECLADO };
  if (key === "-" || key === "_") return { factor: 1 / PASO_TECLADO };
  if (key === "0") return { reiniciar: true };
  return null;
}

export const acotarEscala = (e: number): number => clampEscalaUI(e);

export function leerEscala(a: Pick<Storage, "getItem"> | null): number {
  const n = Number(a?.getItem(CLAVE_ESCALA));
  return n > 0 ? acotarEscala(n) : 1;
}
