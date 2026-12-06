export interface DatosArranque {
  ids: readonly string[];
  pedida?: string | null;
  sembrada?: string | null;
  recordada?: string | null;
}

export interface Destino {
  id: string | null;
  seguirEspacio: boolean;
}

export function elegirDestino(d: DatosArranque): Destino {
  const hay = (id?: string | null): id is string => !!id && d.ids.includes(id);
  const id = hay(d.pedida) ? d.pedida : hay(d.sembrada) ? d.sembrada : hay(d.recordada) ? d.recordada : (d.ids[0] ?? null);
  return { id, seguirEspacio: id !== null && (id === d.pedida || id === d.sembrada) };
}
