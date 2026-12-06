import { invoke } from "@tauri-apps/api/core";

const BITS = { shiftKey: 1 << 17, ctrlKey: 1 << 18, altKey: 1 << 19, metaKey: 1 << 20 } as const;

export function mascara(e: Pick<KeyboardEvent, "shiftKey" | "ctrlKey" | "altKey" | "metaKey">): number {
  return (Object.keys(BITS) as (keyof typeof BITS)[]).reduce((m, k) => (e[k] ? m | BITS[k] : m), 0);
}

export function lineaTecla(e: Pick<KeyboardEvent, "key" | "code" | "shiftKey" | "ctrlKey" | "altKey" | "metaKey">): string {
  return `TECLA '${e.key.length === 1 ? e.key.toLowerCase() : ""}' code=${e.code} mods=${mascara(e)}`;
}

export function lineaRueda(e: Pick<WheelEvent, "deltaX" | "deltaY" | "deltaMode">): string {
  return `DIAL dx=${-e.deltaX} dy=${-e.deltaY} precis=${e.deltaMode === 0} fase=0`;
}

export interface Salida { entorno(nombre: string): Promise<string | null>; escribir(linea: string): Promise<void> }

export const salidaReal: Salida = {
  entorno: (nombre) => invoke<string | null>("plugin:relanzar|entorno", { nombre }),
  escribir: (linea) => invoke<void>("plugin:relanzar|stderr", { linea }),
};

export async function activarSonda(salida: Salida = salidaReal, destino: EventTarget = window): Promise<() => void> {
  const puesta = await salida.entorno("SFMAP_SONDA_DIAL").catch(() => null);
  if (puesta === null || puesta === undefined) return () => {};
  const alTeclear = (ev: Event) => {
    const e = ev as KeyboardEvent;
    if (e.ctrlKey || e.metaKey) return;
    void salida.escribir(lineaTecla(e));
  };
  const alRodar = (ev: Event) => void salida.escribir(lineaRueda(ev as WheelEvent));
  const opciones = { capture: true, passive: true };
  destino.addEventListener("keydown", alTeclear, opciones);
  destino.addEventListener("wheel", alRodar, opciones);
  return () => {
    destino.removeEventListener("keydown", alTeclear, opciones);
    destino.removeEventListener("wheel", alRodar, opciones);
  };
}
