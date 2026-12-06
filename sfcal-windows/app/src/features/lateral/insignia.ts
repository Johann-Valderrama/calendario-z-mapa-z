import type { SyncHealth } from "../modelo";

export function etiquetaSync(salud: SyncHealth, ultimoSync: Date | null, ahora: Date): string {
  if (salud.estado === "syncing") return "sincronizando…";
  if (salud.estado === "error") return "sync con error";
  if (!ultimoSync) return "—";
  const s = Math.trunc((ahora.getTime() - ultimoSync.getTime()) / 1000);
  if (s < 3) return "sync ahora";
  if (s < 60) return `sync hace ${s}s`;
  return `sync hace ${Math.trunc(s / 60)}m`;
}

export function ayudaSync(salud: SyncHealth): string {
  return salud.estado === "error" ? salud.mensaje : "Sync incremental con Google cada 10s";
}
