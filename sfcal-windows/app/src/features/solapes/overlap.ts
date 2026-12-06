
export interface LayoutItem { id: string; start: Date; end: Date }
export interface PositionedItem { id: string; column: number; columnCount: number }

export function layout(items: readonly LayoutItem[]): Map<string, PositionedItem> {
  const orden = items.map((it) => ({ id: it.id, start: it.start.getTime(), end: it.end.getTime() }));
  orden.sort((a, b) => (a.start !== b.start ? a.start - b.start : b.end - a.end));

  const resultado = new Map<string, PositionedItem>();
  let cluster: { id: string; column: number }[] = [];
  let finColumnas: number[] = [];
  let finCluster = -Infinity;

  const cerrar = () => {
    if (cluster.length === 0) return;
    const columnCount = finColumnas.length;
    for (const { id, column } of cluster) resultado.set(id, { id, column, columnCount });
    cluster = [];
    finColumnas = [];
  };

  for (const it of orden) {
    if (it.start >= finCluster) {
      cerrar();
      finCluster = it.end;
    } else {
      finCluster = Math.max(finCluster, it.end);
    }
    const libre = finColumnas.findIndex((fin) => it.start >= fin);
    if (libre >= 0) {
      finColumnas[libre] = it.end;
      cluster.push({ id: it.id, column: libre });
    } else {
      finColumnas.push(it.end);
      cluster.push({ id: it.id, column: finColumnas.length - 1 });
    }
  }
  cerrar();
  return resultado;
}

export const OverlapLayout = { layout };
