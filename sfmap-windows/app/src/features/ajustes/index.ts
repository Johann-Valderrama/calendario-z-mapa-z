import { registrarAtajo, registrarFondo, type Lienzo, type SesionPagina } from "../lienzo";
import { portatilDe } from "../portatil";
import { modoFondo, pintarFondo } from "../tema";
import { HojaAtajos } from "./hoja";
import { instalarEstilos } from "./estilos";
import { Ajustes, type Cambio } from "./servicio";
import { VentanaAjustes } from "./ventana";

export { Ajustes, type Cambio } from "./servicio";
export { temaEfectivo, alternado, MODOS_TEMA, FONDOS, type ModoTema } from "./reglas";
export { gruposDeAtajos, type FilaAtajo, type GrupoAtajos } from "./filas";

export class ControladorAjustes {
  constructor(readonly preferencias: Ajustes, private ventana: VentanaAjustes, private hoja: HojaAtajos) {}
  get ajustesAbierto(): boolean { return this.ventana.abierta; }
  get atajosAbierta(): boolean { return this.hoja.abierta; }
  abrirAjustes(): void { this.hoja.cerrar(); this.ventana.abrir(); }
  cerrarAjustes(): void { this.ventana.cerrar(); }
  alternarAjustes(): void { if (this.ventana.abierta) this.ventana.cerrar(); else this.abrirAjustes(); }
  alternarAtajos(): void { this.ventana.cerrar(); this.hoja.alternar(); }
  cerrarAtajos(): void { this.hoja.cerrar(); }
}

const controladores = new WeakMap<Lienzo, ControladorAjustes>();
export const ajustesDe = (l: Lienzo): ControladorAjustes | undefined => controladores.get(l);

export function activarAjustes(lienzo: Lienzo, sesion: SesionPagina): () => void {
  instalarEstilos();
  const prefs = new Ajustes(lienzo);
  const hoja = new HojaAtajos(lienzo);
  const ventana = new VentanaAjustes(lienzo, sesion, prefs, () => hoja.abrir());
  const c = new ControladorAjustes(prefs, ventana, hoja);
  controladores.set(lienzo, c);
  Object.assign(window, { __sfmapAjustes: c });

  let exportandoDesdeApp = false;
  const quitarFondo = registrarFondo((ctx, info) => pintarFondo(ctx, info, exportandoDesdeApp && info.exportando ? "liso" : modoFondo()));
  const portatil = portatilDe(lienzo);
  if (portatil) {
    const original = portatil.exportarPng.bind(portatil);
    portatil.exportarPng = async (op) => {
      exportandoDesdeApp = true;
      try { return await original(op); } finally { exportandoDesdeApp = false; }
    };
  }

  const menu = (id: string, combo: string, accion: () => void) =>
    registrarAtajo({ id: `ajustes:${id}`, combo, prioridad: 700, enCampos: true, repetir: false, accion });
  const quitarAtajos = [
    menu("abrir", "Ctrl+,", () => c.alternarAjustes()),
    menu("hoja", "Ctrl+/", () => c.alternarAtajos()),
    menu("tema-menu", "Ctrl+T", () => prefs.alternarTema()),
    registrarAtajo({ id: "ajustes:tema", combo: "T", prioridad: 110, repetir: false, accion: () => { prefs.alternarTema(); } }),
    registrarAtajo({
      id: "ajustes:cerrar", combo: "Escape", prioridad: 890, repetir: false, cuando: () => c.atajosAbierta || c.ajustesAbierto,
      accion: () => { if (c.atajosAbierta) c.cerrarAtajos(); else c.cerrarAjustes(); },
    }),
  ];

  return () => {
    for (const q of quitarAtajos) q();
    quitarFondo();
    hoja.cerrar();
    ventana.destruir();
    prefs.destruir();
    controladores.delete(lienzo);
  };
}
