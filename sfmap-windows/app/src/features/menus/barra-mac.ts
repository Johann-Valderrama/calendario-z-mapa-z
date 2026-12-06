import { Menu, MenuItem, PredefinedMenuItem, Submenu } from "@tauri-apps/api/menu";
import { NOMBRE_APP } from "../marca";
import { esMac } from "../plataforma";
import { GRUPOS, type EntradaMenu } from "./entradas";
import { soloPorPosicion } from "./posicional";


export const VENTANA_DOBLE_MS = 150;

const NATIVO: Record<string, string> = { deshacer: "undo", rehacer: "redo", "seleccionar-todo": "selectAll" };
const PREDEFINIDOS: Record<string, "Cut" | "Copy" | "Paste"> = { cortar: "Cut", copiar: "Copy", pegar: "Paste" };

export type ItemMac =
  | { tipo: "propio"; id: string; texto: string; acelerador?: string }
  | { tipo: "predefinido"; item: string; texto?: string }
  | { tipo: "separador" };
export interface MenuMac { titulo: string; items: ItemMac[] }

export const aceleradorDe = (combo?: string): string | undefined => {
  if (combo?.startsWith("Ctrl+")) return `CmdOrCtrl+${combo.slice(5)}`;
  return combo?.startsWith("Shift+") ? combo : undefined;
};

function propio(e: EntradaMenu): ItemMac {
  return { tipo: "propio", id: e.id, texto: e.texto, acelerador: aceleradorDe(e.combo) };
}

function itemsDe(id: string): ItemMac[] {
  const g = GRUPOS.find((x) => x.id === id);
  if (!g) return [];
  const entradas = g.entradas.filter((e) => e === "---" || e.id !== "salir");
  if (entradas[entradas.length - 1] === "---") entradas.pop();
  return entradas.map((e): ItemMac => {
    if (e === "---") return { tipo: "separador" };
    const p = PREDEFINIDOS[e.id];
    return p ? { tipo: "predefinido", item: p, texto: e.texto } : propio(e);
  });
}

export function planMac(): MenuMac[] {
  const todas = GRUPOS.flatMap((g) => g.entradas.filter((e): e is EntradaMenu => e !== "---"));
  const acerca = todas.find((e) => e.id === "acerca")!;
  const ajustes = todas.find((e) => e.id === "ajustes")!;
  const salir = todas.find((e) => e.id === "salir")!;
  return [
    {
      titulo: NOMBRE_APP, items: [
        propio(acerca), propio(ajustes), { tipo: "separador" },
        { tipo: "predefinido", item: "Hide", texto: `Ocultar ${NOMBRE_APP}` },
        { tipo: "propio", id: salir.id, texto: salir.texto, acelerador: "CmdOrCtrl+Q" },
      ],
    },
    { titulo: "Archivo", items: itemsDe("archivo") },
    { titulo: "Edición", items: itemsDe("edicion") },
    { titulo: "Vista", items: itemsDe("vista") },
  ];
}

export interface PuenteMac {
  alMenu(id: string): boolean;
  alTecla(conMeta: boolean): boolean;
}

export interface OpcionesPuente {
  ejecutar(e: EntradaMenu): void;
  lanzar(combo: string): boolean;
  enCampo(): boolean;
  nativo(orden: string): void;
  reloj?: () => number;
}

export function crearPuenteMac(o: OpcionesPuente): PuenteMac {
  const reloj = o.reloj ?? (() => performance.now());
  const entradas = new Map(GRUPOS.flatMap((g) => g.entradas.filter((e): e is EntradaMenu => e !== "---").map((e) => [e.id, e] as const)));
  let ultimaTecla = -Infinity;
  let ultimoMenu = -Infinity;
  let lanzando = false;
  return {
    alMenu(id) {
      const t = reloj();
      if (t - ultimaTecla < VENTANA_DOBLE_MS) return false;
      ultimoMenu = t;
      const e = entradas.get(id);
      if (!e) return false;
      if (!e.combo) { o.ejecutar(e); return true; }
      lanzando = true;
      let atendido: boolean;
      try { atendido = o.lanzar(e.combo); } finally { lanzando = false; }
      const nativo = NATIVO[id];
      if (!atendido && nativo && o.enCampo()) o.nativo(nativo);
      return true;
    },
    alTecla(conMeta) {
      if (!conMeta || lanzando) return false;
      const t = reloj();
      if (t - ultimoMenu < VENTANA_DOBLE_MS) return true;
      ultimaTecla = t;
      return false;
    },
  };
}

const esCampo = (n: Element | null): boolean =>
  !!n && (n instanceof HTMLInputElement || n instanceof HTMLTextAreaElement || (n as HTMLElement).isContentEditable);

export function instalarBarraMac(ejecutar: (e: EntradaMenu) => void, lanzar: (combo: string) => boolean): () => void {
  if (!esMac()) return () => {};
  const puente = crearPuenteMac({
    ejecutar, lanzar,
    enCampo: () => esCampo(document.activeElement),
    nativo: (orden) => document.execCommand(orden),
  });
  const tecla = (ev: KeyboardEvent) => {
    if (soloPorPosicion(ev)) { ev.stopImmediatePropagation(); return; }
    if (puente.alTecla(ev.metaKey)) { ev.preventDefault(); ev.stopImmediatePropagation(); }
  };
  window.addEventListener("keydown", tecla, true);
  void construir(puente).catch((e) => console.error("[sfmap] barra de menu de Mac:", e));
  return () => window.removeEventListener("keydown", tecla, true);
}

async function construir(puente: PuenteMac): Promise<void> {
  const subs = [];
  for (const m of planMac()) {
    const items = [];
    for (const it of m.items) {
      if (it.tipo === "separador") items.push(await PredefinedMenuItem.new({ item: "Separator" }));
      else if (it.tipo === "predefinido") items.push(await PredefinedMenuItem.new({ item: it.item as "Copy", text: it.texto }));
      else items.push(await MenuItem.new({ id: `sf:${it.id}`, text: it.texto, accelerator: it.acelerador, action: () => void puente.alMenu(it.id) }));
    }
    subs.push(await Submenu.new({ text: m.titulo, items }));
  }
  const menu = await Menu.new({ items: subs });
  await menu.setAsAppMenu();
}
