import type { InfoFila, Lateral } from "../lateral";
import { destinoDeFila, destinoUtilCarpeta, destinoUtilPagina, puedeArrastrarCarpeta, type Destino } from "./modelo";


const UMBRAL = 4;

type Origen = { tipo: "pagina" | "carpeta"; id: string; clave: string; arrastrable: boolean; clicEspacio: boolean };

export class Arrastre {
  activo = false;
  private origen: Origen | null = null;
  private x0 = 0;
  private y0 = 0;
  private marcada = "";
  private quitar: (() => void)[] = [];

  constructor(private readonly lat: Lateral) {
    const lista = lat.vista.lista;
    const bajar = (ev: PointerEvent) => this.alBajar(ev);
    const sinNativo = (ev: Event) => ev.preventDefault();
    lista.addEventListener("pointerdown", bajar, true);
    lista.addEventListener("dragstart", sinNativo);
    this.quitar.push(() => lista.removeEventListener("pointerdown", bajar, true), () => lista.removeEventListener("dragstart", sinNativo));
  }

  destruir(): void { this.terminar(); for (const q of this.quitar) q(); }

  decorar(el: HTMLElement, info: InfoFila): void {
    el.classList.toggle("sfl-soltar", this.activo && !!this.marcada && info.clave === this.marcada);
  }

  private infoDe(el: Element | null): InfoFila | null {
    const fila = el?.closest<HTMLElement>(".sfl-fila");
    return (fila && this.lat.vista.filas.find((i) => i.el === fila)) || null;
  }

  private bajoElPuntero(x: number, y: number): InfoFila | null {
    const el = document.elementFromPoint(x, y);
    return el && this.lat.vista.lista.contains(el) ? this.infoDe(el) : null;
  }

  private alBajar(ev: PointerEvent): void {
    if (ev.button !== 0 || !ev.isPrimary) return;
    if (this.origen) this.terminar();
    const t = ev.target as HTMLElement;
    if (t.closest(".sfl-mas, .sfl-edicion")) return;
    const info = this.infoDe(t);
    if (!info?.id) return;
    const { tipo, id, clave } = { tipo: info.tipo, id: info.id, clave: info.clave };
    if (tipo === "pagina") this.origen = { tipo: "pagina", id, clave, arrastrable: true, clicEspacio: false };
    else if (tipo === "carpeta" || tipo === "espacio") {
      this.origen = { tipo: "carpeta", id, clave, arrastrable: puedeArrastrarCarpeta(this.lat.carpetas, id), clicEspacio: tipo === "espacio" };
      if (tipo === "espacio") ev.preventDefault();
    } else return;
    this.x0 = ev.clientX;
    this.y0 = ev.clientY;
    window.addEventListener("pointermove", this.mover);
    window.addEventListener("pointerup", this.soltar);
    window.addEventListener("pointercancel", this.cancelar);
    window.addEventListener("keydown", this.tecla, true);
  }

  private mover = (ev: PointerEvent): void => {
    const o = this.origen;
    if (!o) return;
    if (!this.activo) {
      if (!o.arrastrable || Math.hypot(ev.clientX - this.x0, ev.clientY - this.y0) < UMBRAL) return;
      this.activo = true;
      this.lat.vista.capa.classList.add("sfls-arrastre");
    }
    this.marcar(this.destinoEn(ev.clientX, ev.clientY)?.info ?? null);
  };

  private destinoEn(x: number, y: number): { info: InfoFila; destino: Destino } | null {
    const o = this.origen;
    const info = this.bajoElPuntero(x, y);
    if (!o || !info) return null;
    const l = this.lat;
    const destino = o.tipo === "pagina"
      ? destinoUtilPagina(l.paginas.find((p) => p.id === o.id)?.carpeta ?? null, destinoDeFila(info.fila, l.espacio))
      : destinoUtilCarpeta(l.carpetas, o.id, info.fila, l.espacio);
    return destino ? { info, destino } : null;
  }

  private marcar(info: InfoFila | null): void {
    const clave = info?.clave ?? "";
    if (clave === this.marcada && (!info || info.el.classList.contains("sfl-soltar"))) return;
    for (const f of this.lat.vista.filas) f.el.classList.toggle("sfl-soltar", !!clave && f.clave === clave);
    this.marcada = clave;
  }

  private soltar = (ev: PointerEvent): void => {
    const o = this.origen;
    const fueArrastre = this.activo;
    const meta = fueArrastre && o ? this.destinoEn(ev.clientX, ev.clientY) : null;
    const clic = !fueArrastre && !!o?.clicEspacio && this.bajoElPuntero(ev.clientX, ev.clientY)?.clave === o.clave;
    this.terminar();
    if (!o) return;
    if (clic) { this.lat.irAEspacio(o.id); this.lat.lienzo.canvas.focus({ preventScroll: true }); return; }
    if (!meta) return;
    const d = meta.destino;
    if (o.tipo === "pagina") void this.lat.moverPagina(o.id, "raiz" in d ? null : d.carpeta);
    else void this.lat.anidarCarpeta(o.id, "raiz" in d ? null : d.carpeta);
  };

  private cancelar = (): void => { this.terminar(); };

  private tecla = (ev: KeyboardEvent): void => {
    if (ev.key === "Escape" && this.activo) { ev.preventDefault(); ev.stopPropagation(); this.terminar(); }
  };

  private terminar(): void {
    window.removeEventListener("pointermove", this.mover);
    window.removeEventListener("pointerup", this.soltar);
    window.removeEventListener("pointercancel", this.cancelar);
    window.removeEventListener("keydown", this.tecla, true);
    this.activo = false;
    this.origen = null;
    this.marcar(null);
    this.lat.vista.capa.classList.remove("sfls-arrastre");
  }
}
