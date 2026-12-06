import type { Carpeta, ResumenPagina } from "../biblioteca";
import { porNombre, type Fila } from "../lateral";


export type Orden = (a: string, b: string) => number;

export type Destino = { carpeta: string } | { raiz: true };


export function tramo(visibles: readonly string[], ancla: string | null, hasta: string): string[] {
  const b = visibles.indexOf(hasta);
  if (b < 0) return [];
  const i = ancla === null ? -1 : visibles.indexOf(ancla);
  const a = i < 0 ? b : i;
  return visibles.slice(Math.min(a, b), Math.max(a, b) + 1);
}

export function enOrdenVisible(marcadas: ReadonlySet<string>, visibles: readonly string[]): string[] {
  const vistos = visibles.filter((id) => marcadas.has(id));
  return [...vistos, ...[...marcadas].filter((id) => !vistos.includes(id))];
}

export function avisoBorrarLote(nombres: readonly string[], n: number): { titulo: string; cuerpo: string; boton: string } {
  const lista = nombres.slice(0, 8).map((x) => `· ${x}`).join("\n") + (nombres.length > 8 ? `\n· …y ${nombres.length - 8} más` : "");
  return {
    titulo: `Se borrarán ${n} lienzos`,
    cuerpo: `${lista}\n\nEsto no se puede deshacer desde la app.`,
    boton: `Borrar ${n}`,
  };
}


export function carpetasEnOrden(carpetas: readonly Carpeta[], raiz: string | null, orden: Orden = porNombre): Carpeta[] {
  const fila: Carpeta[] = [];
  for (const madre of carpetas.filter((c) => (c.madre ?? null) === raiz).sort((a, b) => orden(a.nombre, b.nombre))) {
    fila.push(madre);
    fila.push(...carpetas.filter((c) => c.madre === madre.id).sort((a, b) => orden(a.nombre, b.nombre)));
  }
  return fila;
}

export function carpetaVecina(carpetas: readonly Carpeta[], raiz: string | null, actual: string | null, paso: number, orden: Orden = porNombre): string | null {
  const f = carpetasEnOrden(carpetas, raiz, orden);
  if (!f.length) return null;
  const i = f.findIndex((c) => c.id === actual);
  if (i < 0) return f[0].id;
  return f[i + paso]?.id ?? null;
}

export function aPlegar(carpetas: readonly Carpeta[], vieja: string | null, nueva: string): string[] {
  if (!vieja || vieja === nueva) return [];
  const madreDe = new Map(carpetas.map((c) => [c.id, c.madre] as const));
  const dentro = new Set<string>([nueva]);
  let c = madreDe.get(nueva) ?? null;
  for (let pasos = 0; c && pasos < 16; pasos++) { dentro.add(c); c = madreDe.get(c) ?? null; }
  if (dentro.has(vieja)) return [];
  const cerrar = [vieja];
  const madre = madreDe.get(vieja) ?? null;
  if (madre && !dentro.has(madre)) cerrar.push(madre);
  return cerrar;
}

export function lienzosEn(paginas: readonly ResumenPagina[], carpeta: string | null, orden: Orden = porNombre): ResumenPagina[] {
  return paginas.filter((p) => (p.carpeta ?? null) === carpeta).sort((a, b) => orden(a.nombre, b.nombre));
}

export function lienzoVecino(carpetaDelCursor: readonly ResumenPagina[], abierto: string | null, paso: number): string | null {
  if (!carpetaDelCursor.length) return null;
  const i = carpetaDelCursor.findIndex((p) => p.id === abierto);
  if (i < 0) return (paso > 0 ? carpetaDelCursor[0] : carpetaDelCursor[carpetaDelCursor.length - 1]).id;
  return carpetaDelCursor[i + paso]?.id ?? null;
}

export function lienzoEnPosicion(carpetaDelCursor: readonly ResumenPagina[], n: number): string | null {
  return carpetaDelCursor[n]?.id ?? null;
}


export function destinoDeFila(fila: Fila, espacio: string | null): Destino | null {
  switch (fila.tipo) {
    case "espacio": return { carpeta: fila.id };
    case "carpeta": return !fila.madre || fila.madre === espacio ? { carpeta: fila.id } : null;
    case "pagina": return fila.carpeta ? { carpeta: fila.carpeta } : null;
    case "rotulo": return fila.destino;
    case "etiqueta": return null;
  }
}

export function destinoUtilPagina(origen: string | null, d: Destino | null): Destino | null {
  if (!d) return null;
  if ("raiz" in d) return origen !== null ? d : null;
  return d.carpeta !== origen ? d : null;
}

export function puedeArrastrarCarpeta(carpetas: readonly Carpeta[], id: string): boolean {
  return carpetas.some((c) => c.id === id) && !carpetas.some((c) => c.madre === id);
}

export function destinoUtilCarpeta(carpetas: readonly Carpeta[], id: string, fila: Fila, espacio: string | null): Destino | null {
  const yaEsHija = !!carpetas.find((c) => c.id === id)?.madre;
  let d = destinoDeFila(fila, espacio);
  if (fila.tipo === "rotulo" && d && "carpeta" in d && yaEsHija) d = { raiz: true };
  if (!d) return null;
  if ("raiz" in d) return yaEsHija ? d : null;
  const destino = carpetas.find((c) => c.id === d.carpeta);
  return d.carpeta !== id && destino && !destino.madre ? d : null;
}
