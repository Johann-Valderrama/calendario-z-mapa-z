import { invoke } from "@tauri-apps/api/core";

export interface Puertas {
  hayVersionNueva(): Promise<boolean>;
  guardarAhora(): Promise<unknown>;
  relanzar(): Promise<boolean>;
  refrescarDia(): Promise<unknown>;
  recargar(): Promise<unknown>;
}

export const puertasReales = {
  hayVersionNueva: () => invoke<boolean>("plugin:relanzar|hay_version_nueva").catch(() => false),
  relanzar: () => invoke<boolean>("plugin:relanzar|relanzar_si_hay").catch(() => false),
};

export async function recargarORelanzar(p: Puertas): Promise<boolean> {
  if (await p.hayVersionNueva()) {
    await p.guardarAhora();
    if (await p.relanzar()) return true;
  }
  void p.refrescarDia().catch(() => undefined);
  await p.recargar();
  return false;
}
