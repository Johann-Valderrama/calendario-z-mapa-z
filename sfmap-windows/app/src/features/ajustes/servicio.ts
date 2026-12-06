import { getCurrentWindow } from "@tauri-apps/api/window";
import type { Lienzo } from "../lienzo";
import { ponerModoFondo, temaDe, temaPorNombre, type ModoFondo } from "../tema";
import { guardarFondo, guardarMinimapa, guardarTema, leerFondo, leerMinimapa, leerTema } from "./preferencias";
import { alternado, temaEfectivo, type ModoTema } from "./reglas";

export type Cambio = "tema" | "fondo" | "minimapa";

export class Ajustes {
  private _tema: ModoTema;
  private _fondo: ModoFondo;
  private _minimapa: boolean;
  private oyentes = new Set<(c: Cambio) => void>();
  private medio: MediaQueryList | null;
  private alSistema = () => { if (this._tema === "sistema") this.aplicarTema(); };

  constructor(private lienzo: Lienzo) {
    this._tema = leerTema();
    this._fondo = leerFondo();
    this._minimapa = leerMinimapa();
    this.medio = typeof matchMedia === "function" ? matchMedia("(prefers-color-scheme: dark)") : null;
    this.medio?.addEventListener("change", this.alSistema);
    ponerModoFondo(lienzo, this._fondo);
    this.aplicarTema();
  }

  destruir(): void { this.medio?.removeEventListener("change", this.alSistema); this.oyentes.clear(); }

  get modoTema(): ModoTema { return this._tema; }
  get tema(): "claro" | "oscuro" { return temaEfectivo(this._tema, this.medio?.matches ?? false); }
  get fondo(): ModoFondo { return this._fondo; }
  get minimapa(): boolean { return this._minimapa; }

  alCambiar(f: (c: Cambio) => void): () => void { this.oyentes.add(f); return () => this.oyentes.delete(f); }
  private avisar(c: Cambio): void { for (const f of [...this.oyentes]) f(c); }

  ponerTema(m: ModoTema): void {
    this._tema = m;
    guardarTema(m);
    this.aplicarTema();
  }
  alternarTema(): void { this.ponerTema(alternado(temaDe(this.lienzo.tema).nombre)); }

  ponerFondo(f: ModoFondo): void {
    this._fondo = f;
    guardarFondo(f);
    ponerModoFondo(this.lienzo, f);
    this.avisar("fondo");
  }

  ponerMinimapa(v: boolean): void {
    this._minimapa = v;
    guardarMinimapa(v);
    this.avisar("minimapa");
  }

  private aplicarTema(): void {
    const nombre = this.tema;
    const t = temaPorNombre(nombre);
    this.lienzo.ponerTema(t);
    document.documentElement.style.colorScheme = nombre === "oscuro" ? "dark" : "light";
    document.body.style.background = t.lienzo;
    if ("__TAURI_INTERNALS__" in window) {
      void getCurrentWindow().setTheme(this._tema === "sistema" ? null : nombre === "oscuro" ? "dark" : "light").catch(() => undefined);
    }
    this.avisar("tema");
  }
}
