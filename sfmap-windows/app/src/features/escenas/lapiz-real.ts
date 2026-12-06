import { invoke } from "@tauri-apps/api/core";
import type { Lienzo } from "../lienzo";
import type { Entorno } from "../hojas-dev";
import { el } from "../modelo";
import { esperar } from "./conductor";

const MARCA = "banco/lapiz-real";

export const unir = (carpeta: string, nombre: string) => `${carpeta.replace(/[\\/]+$/, "")}${carpeta.includes("\\") ? "\\" : "/"}${nombre}`;

export async function lapizRealPedido(entorno: Entorno): Promise<boolean> {
  const cwd = await entorno.cwd().catch(() => "");
  const texto = await entorno.leerTexto(cwd ? unir(cwd, MARCA) : MARCA).catch(() => "");
  return texto.length > 0;
}

const tintas = (l: Lienzo) => l.elementos.filter((e) => el.tipo(e) === "ink").length;

function marcar(l: Lienzo): void {
  const r = l.canvas.getBoundingClientRect();
  const linea = `LAPIZ_REAL espera ventana=${window.innerWidth}x${window.innerHeight} centro=${Math.round(r.left + r.width / 2)},${Math.round(r.top + r.height / 2)}`;
  void invoke<void>("plugin:relanzar|stderr", { linea }).catch(() => undefined);
}

export async function esperarTrazoReal(l: Lienzo, limiteS = 90): Promise<boolean> {
  const antes = tintas(l);
  const fin = performance.now() + limiteS * 1000;
  while (performance.now() < fin) {
    marcar(l);
    for (let i = 0; i < 10; i++) {
      await esperar(0.1);
      if (tintas(l) > antes) { await esperar(0.4); return true; }
    }
  }
  return false;
}
