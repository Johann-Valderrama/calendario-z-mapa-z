export class Seleccion {
  private ids = new Set<string>();
  private oyentes = new Set<() => void>();

  get conjunto(): ReadonlySet<string> { return this.ids; }
  get lista(): string[] { return [...this.ids]; }
  get tamano(): number { return this.ids.size; }
  get vacia(): boolean { return this.ids.size === 0; }
  tiene(id: string): boolean { return this.ids.has(id); }

  poner(ids: Iterable<string>): void { this.cambiar(new Set(ids)); }
  agregar(ids: Iterable<string>): void { this.cambiar(new Set([...this.ids, ...ids])); }
  quitar(ids: Iterable<string>): void {
    const fuera = new Set(ids);
    this.cambiar(new Set([...this.ids].filter((i) => !fuera.has(i))));
  }
  alternar(id: string): void {
    const s = new Set(this.ids);
    if (s.has(id)) s.delete(id); else s.add(id);
    this.cambiar(s);
  }
  limpiar(): void { this.cambiar(new Set()); }
  filtrar(existe: (id: string) => boolean): void { this.cambiar(new Set([...this.ids].filter(existe))); }

  on(f: () => void): () => void {
    this.oyentes.add(f);
    return () => this.oyentes.delete(f);
  }

  private cambiar(s: Set<string>): void {
    if (s.size === this.ids.size && [...s].every((i) => this.ids.has(i))) return;
    this.ids = s;
    for (const f of this.oyentes) f();
  }
}
