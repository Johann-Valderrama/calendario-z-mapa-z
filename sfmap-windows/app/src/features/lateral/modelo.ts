import type { Carpeta, ResumenPagina } from "../biblioteca";


const colador = new Intl.Collator("es", { numeric: true, sensitivity: "base" });
export const porNombre = (a: string, b: string): number => colador.compare(a, b);

export function raizDe(carpetas: readonly Carpeta[], carpeta: string | null | undefined): string | null {
  if (!carpeta) return null;
  const madreDe = new Map(carpetas.map((c) => [c.id, c.madre] as const));
  if (!madreDe.has(carpeta)) return null;
  let id = carpeta;
  for (let pasos = 0; pasos < 16; pasos++) {
    const m = madreDe.get(id);
    if (!m) break;
    id = m;
  }
  return id;
}

export function carpetasDe(carpetas: readonly Carpeta[], espacio: string | null): Carpeta[] {
  if (!espacio) return [];
  return carpetas.filter((c) => c.id !== espacio && raizDe(carpetas, c.id) === espacio);
}

export function paginasDe(paginas: readonly ResumenPagina[], carpetas: readonly Carpeta[], espacio: string | null): ResumenPagina[] {
  return paginas.filter((p) => raizDe(carpetas, p.carpeta) === espacio);
}

export function espacios(carpetas: readonly Carpeta[], paginas: readonly ResumenPagina[]): { carpeta: Carpeta; cuenta: number }[] {
  return carpetas.filter((c) => !c.madre).sort((a, b) => porNombre(a.nombre, b.nombre))
    .map((c) => ({ carpeta: c, cuenta: paginasDe(paginas, carpetas, c.id).length }));
}

export function lienzosDe(paginas: readonly ResumenPagina[], carpeta: string | null): ResumenPagina[] {
  return paginas.filter((p) => p.carpeta === carpeta).sort((a, b) => porNombre(a.nombre, b.nombre));
}

export function lienzoVecino(paginas: readonly ResumenPagina[], activa: string | null, paso: 1 | -1, orden = porNombre): string | null {
  const carpeta = paginas.find((p) => p.id === activa)?.carpeta;
  if (!carpeta) return null;
  const hermanas = paginas.filter((p) => p.carpeta === carpeta).sort((a, b) => orden(a.nombre, b.nombre));
  return hermanas[hermanas.findIndex((p) => p.id === activa) + paso]?.id ?? null;
}

export function rutaDe(paginas: readonly ResumenPagina[], carpetas: readonly Carpeta[], id: string | null): string | null {
  const f = paginas.find((p) => p.id === id)?.carpeta;
  const c = f ? carpetas.find((x) => x.id === f) : undefined;
  if (!c) return null;
  const madre = c.madre ? carpetas.find((x) => x.id === c.madre) : undefined;
  return madre ? `${madre.nombre} › ${c.nombre}` : c.nombre;
}

export function nombreLargoDe(carpetas: readonly Carpeta[], id: string): string {
  const c = carpetas.find((x) => x.id === id);
  if (!c) return "?";
  const m = c.madre ? carpetas.find((x) => x.id === c.madre) : undefined;
  return m ? `${m.nombre} › ${c.nombre}` : c.nombre;
}

export function firmaListas(paginas: readonly ResumenPagina[], carpetas: readonly Carpeta[]): string {
  return JSON.stringify([
    paginas.map((p) => [p.id, p.nombre, p.carpeta]),
    carpetas.map((c) => [c.id, c.nombre, c.madre]),
  ]);
}


export interface EntradaPlan {
  paginas: readonly ResumenPagina[];
  carpetas: readonly Carpeta[];
  espacio: string | null;
  expandidas: ReadonlySet<string>;
  filtro: string;
  orden?: (a: string, b: string) => number;
}

export type DestinoFila = { carpeta: string } | { raiz: true };

export type Fila =
  | { tipo: "espacio"; id: string; nombre: string; cuenta: number }
  | { tipo: "rotulo"; texto: string; cuenta: number; destino: DestinoFila | null }
  | { tipo: "carpeta"; id: string; nombre: string; madre: string | null; abierta: boolean; sangria: number }
  | { tipo: "pagina"; id: string; nombre: string; carpeta: string | null; sangria: number }
  | { tipo: "etiqueta"; texto: string; sangria: number };

export const TEXTO_SIN_RESULTADOS = "Nada con ese nombre.";
export const TEXTO_SIN_ESPACIOS = "Todavía no hay espacios.";
export const TEXTO_SIN_LIENZOS = "Todavía no hay lienzos aquí.";
export const TEXTO_CARPETA_VACIA = "vacía";

export function planDe(e: EntradaPlan): Fila[] {
  const ord = e.orden ?? porNombre;
  const coincide = (p: ResumenPagina) => !e.filtro || p.nombre.toLowerCase().includes(e.filtro);
  const filas: Fila[] = [];

  if (!e.espacio) {
    if (e.filtro) {
      const hallados = e.paginas.filter(coincide).sort((a, b) => ord(a.nombre, b.nombre));
      for (const p of hallados) filas.push({ tipo: "pagina", id: p.id, nombre: p.nombre, carpeta: p.carpeta, sangria: 6 });
      if (!hallados.length) filas.push({ tipo: "etiqueta", texto: TEXTO_SIN_RESULTADOS, sangria: 10 });
      return filas;
    }
    const lista = espacios(e.carpetas, e.paginas);
    lista.sort((a, b) => ord(a.carpeta.nombre, b.carpeta.nombre));
    for (const { carpeta, cuenta } of lista) filas.push({ tipo: "espacio", id: carpeta.id, nombre: carpeta.nombre, cuenta });
    if (!lista.length) filas.push({ tipo: "etiqueta", texto: TEXTO_SIN_ESPACIOS, sangria: 10 });
    const sueltas = paginasDe(e.paginas, e.carpetas, null).sort((a, b) => ord(a.nombre, b.nombre));
    if (sueltas.length) {
      filas.push({ tipo: "rotulo", texto: "SIN ESPACIO", cuenta: sueltas.length, destino: { raiz: true } });
      for (const p of sueltas) filas.push({ tipo: "pagina", id: p.id, nombre: p.nombre, carpeta: p.carpeta, sangria: 6 });
    }
    return filas;
  }

  const visibles = paginasDe(e.paginas, e.carpetas, e.espacio).filter(coincide);
  const nombre = e.carpetas.find((c) => c.id === e.espacio)?.nombre ?? "?";
  filas.push({ tipo: "rotulo", texto: nombre.toUpperCase(), cuenta: visibles.length, destino: { carpeta: e.espacio } });
  const subs = e.carpetas.filter((c) => c.madre === e.espacio).sort((a, b) => ord(a.nombre, b.nombre));
  for (const c of subs) rama(e, ord, c, 0, visibles, filas);
  for (const p of visibles.filter((x) => x.carpeta === e.espacio).sort((a, b) => ord(a.nombre, b.nombre))) {
    filas.push({ tipo: "pagina", id: p.id, nombre: p.nombre, carpeta: p.carpeta, sangria: 6 });
  }
  if (!visibles.length) filas.push({ tipo: "etiqueta", texto: e.filtro ? TEXTO_SIN_RESULTADOS : TEXTO_SIN_LIENZOS, sangria: 10 });
  return filas;
}

function rama(e: EntradaPlan, ord: (a: string, b: string) => number, c: Carpeta, sangria: number, visibles: ResumenPagina[], filas: Fila[]): void {
  const hijas = visibles.filter((p) => p.carpeta === c.id).sort((a, b) => ord(a.nombre, b.nombre));
  const subs = e.carpetas.filter((x) => x.madre === c.id).sort((a, b) => ord(a.nombre, b.nombre));
  if (e.filtro && !hijas.length && !subs.length) return;
  const abierta = e.expandidas.has(c.id) || !!e.filtro;
  filas.push({ tipo: "carpeta", id: c.id, nombre: c.nombre, madre: c.madre, abierta, sangria });
  if (!abierta) return;
  if (sangria < 16 * 16) for (const s of subs) rama(e, ord, s, sangria + 16, visibles, filas);
  for (const p of hijas) filas.push({ tipo: "pagina", id: p.id, nombre: p.nombre, carpeta: p.carpeta, sangria: sangria + 18 });
  if (!hijas.length && !subs.length) filas.push({ tipo: "etiqueta", texto: TEXTO_CARPETA_VACIA, sangria: sangria + 22 });
}

export const puedeTenerSubcarpetas = (c: Carpeta): boolean => !c.madre;

export function destinosDeCarpeta(carpetas: readonly Carpeta[], id: string): { destinos: Carpeta[]; puedeSalir: boolean } {
  const propia = carpetas.find((c) => c.id === id);
  if (!propia || carpetas.some((c) => c.madre === id)) return { destinos: [], puedeSalir: false };
  return { destinos: carpetas.filter((c) => c.id !== id && !c.madre), puedeSalir: !!propia.madre };
}

export function recortarMedio(texto: string, max: number): string {
  const t = [...texto];
  if (t.length <= max || max < 3) return texto;
  const util = max - 1;
  const izq = Math.ceil(util / 2), der = Math.floor(util / 2);
  return t.slice(0, izq).join("") + "…" + t.slice(t.length - der).join("");
}
