import { confirmar, type Extension, type InfoFila, type ItemMenuExt, type Lateral } from "../lateral";
import { avisoBorrarLote, enOrdenVisible, tramo } from "./modelo";

export class Lote {
  readonly marcadas = new Set<string>();
  private ancla: string | null = null;

  constructor(private readonly lat: Lateral) {}

  private visibles(): string[] {
    return this.lat.vista.filas.filter((f) => f.tipo === "pagina" && f.id).map((f) => f.id as string);
  }

  ids(): string[] { return enOrdenVisible(this.marcadas, this.visibles()); }

  repintar(): void {
    for (const f of this.lat.vista.filas) if (f.tipo === "pagina") this.marcar(f.el, f.id);
  }

  marcar(el: HTMLElement, id: string | null): void {
    const en = !!id && this.marcadas.has(id);
    el.classList.toggle("sfl-lote", en);
    if (en) el.setAttribute("data-lote", "1"); else el.removeAttribute("data-lote");
  }

  limpiar(): void {
    if (this.marcadas.size) { this.marcadas.clear(); this.repintar(); }
    this.ancla = null;
  }

  podar(): void {
    const vivos = new Set(this.lat.paginas.map((p) => p.id));
    for (const id of [...this.marcadas]) if (!vivos.has(id)) this.marcadas.delete(id);
    if (this.ancla && !vivos.has(this.ancla)) this.ancla = null;
  }

  pulsar(ev: MouseEvent, id: string): boolean {
    if (ev.ctrlKey || ev.metaKey) {
      if (this.marcadas.has(id)) this.marcadas.delete(id);
      else { this.marcadas.add(id); this.ancla = id; }
      this.repintar();
      return true;
    }
    if (ev.shiftKey) {
      for (const x of tramo(this.visibles(), this.ancla, id)) this.marcadas.add(x);
      this.repintar();
      return true;
    }
    if (this.marcadas.size) { this.marcadas.clear(); this.repintar(); }
    this.ancla = id;
    return false;
  }

  menu(info: InfoFila, items: ItemMenuExt[]): ItemMenuExt[] | void {
    if (info.tipo !== "pagina" || !info.id || this.marcadas.size < 2 || !this.marcadas.has(info.id)) return;
    const n = this.marcadas.size;
    return items.map((it) => (it.id === "borrar"
      ? { id: "borrar-lote", texto: `Borrar ${n} lienzos…`, peligro: true, accion: () => { void this.borrarLote(); } }
      : it));
  }

  async borrarLote(): Promise<number> {
    const ids = this.ids();
    if (!ids.length) return 0;
    const nombres = ids.map((id) => this.lat.nombreDePagina(id)).filter((n): n is string => !!n);
    const aviso = avisoBorrarLote(nombres, ids.length);
    const r = await confirmar(this.lat.vista.modal, {
      titulo: aviso.titulo,
      cuerpo: aviso.cuerpo,
      botones: [{ texto: aviso.boton, valor: "borrar", peligro: true }, { texto: "Cancelar", valor: "cancelar" }],
      alCancelar: "cancelar",
      testid: "dialogo-borrar-lote",
    });
    if (r !== "borrar") return 0;
    const hechos = await this.lat.borrarPaginas(ids);
    this.marcadas.clear();
    this.ancla = null;
    this.repintar();
    return hechos;
  }

  extension(): Pick<Extension, "alPulsarPagina" | "itemsMenu"> {
    return {
      alPulsarPagina: (ev, id) => this.pulsar(ev, id),
      itemsMenu: (info, items) => this.menu(info, items),
    };
  }
}
