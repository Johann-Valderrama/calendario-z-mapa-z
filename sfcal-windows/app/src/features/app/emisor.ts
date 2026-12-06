
export class Emisor<T> {
  private oyentes = new Set<(valor: T) => void>();

  suscribir(fn: (valor: T) => void): () => void {
    this.oyentes.add(fn);
    return () => {
      this.oyentes.delete(fn);
    };
  }

  emitir(valor: T): void {
    for (const fn of [...this.oyentes]) {
      try {
        fn(valor);
      } catch (e) {
        console.error("[sfcal] un oyente falló:", e);
      }
    }
  }
}
