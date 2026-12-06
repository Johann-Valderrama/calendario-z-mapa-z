import { el } from "../modelo";
import { registrarAtajo, registrarGesto, type Lienzo } from "../lienzo";
import { esAtajoDeMenu } from "../modo-clase";
import { ponerVeloRecorte } from "../superposiciones";
import { aplicar, parcheQuitar, parcheRecorte, SesionRecorte, tieneRecorte } from "./recorte";
import { seleccionados } from "./acciones";

export interface ModoRecorte {
  readonly activo: boolean;
  readonly sesion: SesionRecorte | null;
  iniciar(): boolean;
  confirmar(): void;
  cancelar(): void;
  quitar(): void;
  puedeQuitar(): boolean;
}

export function crearModoRecorte(l: Lienzo): ModoRecorte {
  let sesion: SesionRecorte | null = null;
  const velo = () => ponerVeloRecorte(l, sesion ? { ...sesion.seleccion } : null);

  const modo: ModoRecorte = {
    get activo() { return sesion !== null; },
    get sesion() { return sesion; },

    iniciar() {
      const sel = seleccionados(l);
      if (sel.length !== 1 || el.tipo(sel[0]) !== "image" || el.bloqueado(sel[0])) return false;
      const e = sel[0];
      sesion = new SesionRecorte(el.id(e), { x: el.x(e), y: el.y(e), width: el.ancho(e), height: el.alto(e) });
      velo();
      return true;
    },

    confirmar() {
      const r = sesion;
      const e = r ? l.porId(r.id) : undefined;
      sesion = null;
      velo();
      if (!r || !e) return;
      const ap = r.recorta ? aplicar(e, r.seleccion) : null;
      if (!ap) return;
      l.editar("recortar", (els) => els.map((x) => (el.id(x) === r.id ? el.tocar(x, parcheRecorte(ap.crop, ap.caja)) : x)));
    },

    cancelar() {
      sesion = null;
      velo();
    },

    puedeQuitar() {
      return seleccionados(l).some((e) => el.tipo(e) === "image" && tieneRecorte(e));
    },

    quitar() {
      const ids = new Set(l.seleccion.conjunto);
      l.editar("quitar recorte", (els) => els.map((e) => (ids.has(el.id(e)) && el.tipo(e) === "image" ? el.tocar(e, parcheQuitar(e)) : e)));
    },
  };

  return modo;
}

export function registrarModoRecorte(l: Lienzo, modo: ModoRecorte): () => void {
  const quitar = [
    registrarGesto({
      id: "edicion:recorte", prioridad: 9000,
      pulsar(ev) {
        const s = modo.sesion;
        if (!s || ev.boton !== 0) return undefined;
        s.empezar(ev.mundo);
        ponerVeloRecorte(l, { ...s.seleccion });
        return {
          cursor: "crosshair",
          mover: (e) => { s.mover(e.mundo); ponerVeloRecorte(l, { ...s.seleccion }); },
          soltar: () => { s.soltar(); ponerVeloRecorte(l, { ...s.seleccion }); },
          cancelar: () => { s.soltar(); ponerVeloRecorte(l, { ...s.seleccion }); },
        };
      },
      sobrevolar: () => (modo.activo ? "crosshair" : undefined),
    }),
    registrarAtajo({
      id: "edicion:recorte-teclas", combo: "*", prioridad: 900, cuando: () => modo.activo,
      accion(ev) {
        if (esAtajoDeMenu(ev)) return false;
        if (ev.codigo === "Enter" || ev.codigo === "NumpadEnter") modo.confirmar();
        else if (ev.tecla === "Escape") modo.cancelar();
        return true;
      },
    }),
  ];
  return () => quitar.forEach((q) => q());
}
