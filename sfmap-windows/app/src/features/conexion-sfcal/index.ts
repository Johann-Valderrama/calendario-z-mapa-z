import { invoke } from "@tauri-apps/api/core";

export interface Apertura {
  estado: "abriendo" | "no-encontrada" | "fallo";
  visible: string;
  motivo: string | null;
}

export type Abridor = (nombre: string, vista: string | null) => Promise<Apertura>;

export const abridorTauri: Abridor = (nombre, vista) => invoke<Apertura>("plugin:conexion|abrir_app", { nombre, vista });

const WEB: Record<string, string> = { todoist: "https://app.todoist.com/app/today" };

export interface PuertasApp {
  abrirUrl(url: string): Promise<void>;
  decir(texto: string, error: boolean): void;
}

export async function abrirApp(nombre: string, vista: string | null, p: PuertasApp, abridor: Abridor = abridorTauri): Promise<Apertura> {
  let r: Apertura;
  try {
    r = await abridor(nombre, vista);
  } catch (e) {
    r = { estado: "fallo", visible: nombre, motivo: e instanceof Error ? e.message : String(e) };
  }
  if (r.estado === "abriendo") p.decir(`abriendo ${r.visible}…`, false);
  else if (r.estado === "fallo") p.decir(`⚠︎ ${r.visible}: ${r.motivo ?? ""}`, true);
  else if (WEB[nombre]) {
    await p.abrirUrl(WEB[nombre]);
    p.decir(`${nombre} no está instalada · abriendo su web`, false);
  } else p.decir(`⚠︎ no encuentro la app «${r.visible}» — ¿está instalada?`, true);
  return r;
}
