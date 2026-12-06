import { invoke } from "@tauri-apps/api/core";
import { abrir } from "../biblioteca";
import { correr, crearBancoLienzo, type Banco } from "../cronometro";
import type { Lienzo } from "../lienzo";
import { modoClaseDe } from "../modo-clase";

export interface PuertasMedir {
  cargar(id: string): Promise<Banco & { cerrar?(): void }>;
  salir(codigo: number, lineas: string[]): Promise<void>;
}

export async function ejecutarMedir(valores: Record<string, string>, puertas: PuertasMedir): Promise<void> {
  const lineas: string[] = [];
  const zoom = valores.zoom !== undefined ? Number(valores.zoom) : null;
  const abiertos: { cerrar?(): void }[] = [];
  try {
    await correr(valores.id, async (id) => { const b = await puertas.cargar(id); abiertos.push(b); return b; }, zoom, (l) => lineas.push(l));
  } finally {
    for (const b of abiertos) b.cerrar?.();
  }
  await puertas.salir(0, lineas);
}

export function medirDeLaApp(lienzo: Lienzo, valores: Record<string, string>): Promise<void> {
  return ejecutarMedir(valores, {
    async cargar(id) {
      const p = await abrir(id);
      const clase = modoClaseDe(lienzo);
      if (!clase) throw new Error("el modo clase no esta activo en la app");
      return crearBancoLienzo(p.nombre, p.documento, clase);
    },
    salir: (codigo, lineas) => invoke<void>("plugin:medir|salir", { codigo, lineas }),
  });
}
