export interface ElementoMedible {
  id: string;
  tipo: string;
  desdeId?: string | null;
  hastaId?: string | null;
}

export type AjusteDePintor = "sinSombras" | "sinTexto" | "modoClase";

export interface Banco {
  nombre: string;
  elementos: readonly ElementoMedible[];
  reloj(): number;
  pintar(): void;
  pintarVacio(fondo: "liso" | "puntos"): void;
  conAjuste(ajuste: AjusteDePintor, f: () => void): void;
  imantar(id: string): void;
  rerutear(movidos: ReadonlySet<string>, rapido: boolean): void;
  reruteaTodo(): void;
  fijarZoom(zoom: number): void;
}

export const rutaMedir = (args: readonly string[]): string | null => {
  const i = args.indexOf("--medir");
  return i >= 0 && i + 1 < args.length ? args[i + 1] : null;
};

export const zoomPedido = (args: readonly string[]): number | null => {
  const i = args.indexOf("--zoom");
  const z = i >= 0 && i + 1 < args.length ? Number(args[i + 1]) : NaN;
  return Number.isFinite(z) && z > 0 ? z : null;
};

const f2 = (n: number) => n.toFixed(2);

export function medir(banco: Banco, zoom: number | null = null): string[] {
  const salida: string[] = [];
  const ms = (n: number, f: () => void): number => {
    const t0 = banco.reloj();
    for (let i = 0; i < n; i++) f();
    return (banco.reloj() - t0) / n;
  };
  const els = banco.elementos;
  const conectores = els.filter((e) => e.tipo === "connector").length;
  salida.push(`MEDIR página '${banco.nombre}' · ${els.length} elementos (${conectores} conectores)`);

  if (zoom !== null) {
    banco.fijarZoom(zoom);
    salida.push(`MEDIR zoom fijado en ${f2(zoom)} (cámara centrada en el encuadre)`);
  }

  ms(3, () => banco.pintar());
  const pintar = ms(10, () => banco.pintar());

  ms(3, () => banco.pintarVacio("liso"));
  const suelo = ms(10, () => banco.pintarVacio("liso"));
  const conReticula = ms(10, () => banco.pintarVacio("puntos"));
  salida.push(`MEDIR desglose · suelo=${f2(suelo)}ms retícula=${f2(conReticula - suelo)}ms elementos=${f2(pintar - conReticula)}ms (${els.length} elementos)`);

  let sinSombra = 0;
  let sinTexto = 0;
  let enClase = 0;
  banco.conAjuste("sinSombras", () => { sinSombra = ms(10, () => banco.pintar()); });
  banco.conAjuste("sinTexto", () => { sinTexto = ms(10, () => banco.pintar()); });
  salida.push(`MEDIR texto = ${f2(pintar - sinTexto)}ms de los elementos`);
  salida.push(`MEDIR sombras = ${f2(pintar - sinSombra)}ms de los elementos`);

  banco.conAjuste("modoClase", () => { enClase = ms(10, () => banco.pintar()); });
  salida.push(`MEDIR modo clase (F5) = ${f2(enClase)}ms  (${(enClase / pintar * 100).toFixed(0)}% del normal)`);

  const grado = new Map<string, number>();
  for (const c of els) {
    if (c.tipo !== "connector") continue;
    grado.set(c.desdeId ?? "", (grado.get(c.desdeId ?? "") ?? 0) + 1);
    grado.set(c.hastaId ?? "", (grado.get(c.hastaId ?? "") ?? 0) + 1);
  }
  let movible: ElementoMedible | undefined;
  for (const e of els) {
    if (e.tipo === "connector") continue;
    if (movible === undefined || (grado.get(movible.id) ?? 0) < (grado.get(e.id) ?? 0)) movible = e;
  }
  const id = movible?.id ?? "";
  salida.push(`MEDIR se arrastra '${movible?.id ?? "?"}' con ${grado.get(id) ?? 0} flechas colgando`);

  const imantar = ms(50, () => banco.imantar(id));
  const movidos = new Set([id]);
  const rerutear = ms(50, () => banco.rerutear(movidos, true));
  const ruteoBueno = ms(10, () => banco.rerutear(movidos, false));
  const todo = ms(5, () => banco.reruteaTodo());

  salida.push(`MEDIR pintar=${f2(pintar)}ms imantar=${f2(imantar)}ms rerutear(rapido)=${f2(rerutear)}ms rerutear(bueno)=${f2(ruteoBueno)}ms reruteaTodo=${f2(todo)}ms`);
  salida.push(`MEDIR fotograma de arrastre ≈ ${f2(pintar + imantar + rerutear)}ms  (presupuesto 8.3ms a 120Hz)`);
  return salida;
}

export async function correr(
  idPagina: string,
  cargar: (id: string) => Promise<Banco>,
  zoom: number | null,
  salida: (linea: string) => void,
): Promise<void> {
  let banco: Banco;
  try {
    banco = await cargar(idPagina);
  } catch (e) {
    salida(`MEDIR_ERROR ${String(e)}`);
    return;
  }
  for (const linea of medir(banco, zoom)) salida(linea);
}
