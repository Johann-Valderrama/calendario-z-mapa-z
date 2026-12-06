import type { RegistroAtajos } from "./atajos";
import { Emisor } from "./emisor";
import { MODOS, type EstadoApp, type ModoVista } from "./estado";
import type { App } from "./app";

export interface Vista {
  id: ModoVista;
  tecla: string;
  titulo: string;
  alias?: readonly string[];
  montar(contenedor: HTMLElement, app: App): (() => void) | void;
}

interface Entrada {
  vista: Vista;
  quitarAtajo: () => void;
}

export class RegistroVistas {
  private entradas: Entrada[] = [];
  private emisor = new Emisor<ModoVista>();

  constructor(
    private atajos: RegistroAtajos,
    private estado: EstadoApp,
  ) {}

  registrar(vista: Vista): () => void {
    const quitarAtajo = this.atajos.registrar({
      id: `modo:${vista.id}`,
      combo: [vista.tecla, ...(vista.alias ?? [])],
      accion: () => this.estado.setMode(vista.id),
    });
    const e: Entrada = { vista, quitarAtajo };
    this.entradas.push(e);
    this.emisor.emitir(vista.id);
    return () => {
      if (!this.entradas.includes(e)) return;
      this.entradas = this.entradas.filter((x) => x !== e);
      quitarAtajo();
      this.emisor.emitir(vista.id);
    };
  }

  vista(id: ModoVista): Vista | null {
    for (let i = this.entradas.length - 1; i >= 0; i--) if (this.entradas[i].vista.id === id) return this.entradas[i].vista;
    return null;
  }

  todas(): Vista[] {
    return MODOS.map((m) => this.vista(m.id)).filter((v): v is Vista => v !== null);
  }

  suscribir(fn: (id: ModoVista) => void): () => void {
    return this.emisor.suscribir(fn);
  }
}

const DURACION_FECHA = 0.15;

function aparecer(contenedor: HTMLElement): void {
  if (typeof contenedor.animate !== "function") return;
  contenedor.animate([{ opacity: 0 }, { opacity: 1 }], { duration: DURACION_FECHA * 1000, easing: "ease-out" });
}

export function montarContenido(contenedor: HTMLElement, app: App): () => void {
  let actual: { vista: Vista | null; limpiar: (() => void) | null } = { vista: null, limpiar: null };
  const pintar = () => {
    const v = app.vistas.vista(app.estado.mode);
    contenedor.dataset.modo = app.estado.mode;
    if (v === actual.vista && contenedor.dataset.montada === "1") return;
    actual.limpiar?.();
    contenedor.replaceChildren();
    contenedor.dataset.montada = "1";
    const limpiar = v ? v.montar(contenedor, app) : undefined;
    actual = { vista: v, limpiar: limpiar ?? null };
  };
  const q1 = app.estado.suscribir((c) => {
    if (c.campos.has("mode")) pintar();
    if (c.animacion === DURACION_FECHA && (c.campos.has("mode") || c.campos.has("focusDate"))) aparecer(contenedor);
  });
  const q2 = app.vistas.suscribir((id) => {
    if (id === app.estado.mode) pintar();
  });
  pintar();
  return () => {
    q1();
    q2();
    actual.limpiar?.();
    contenedor.replaceChildren();
    delete contenedor.dataset.montada;
  };
}
