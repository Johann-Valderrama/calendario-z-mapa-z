import { getCurrentWindow } from "@tauri-apps/api/window";
import { registrarAtajo, type Lienzo, type SesionPagina } from "../lienzo";
import * as biblioteca from "../biblioteca";
import { cerrarEditor, editorAbierto } from "../editor-texto";
import { Guardado, type InfoGuardado } from "./guardado";

export { Guardado, type InfoGuardado, type Puertas } from "./guardado";
export { DEBOUNCE_MS, LENTO_MS, SONDEO_MS, TOPE_CIERRE_MS, debeRecargar, causaDe, type EstadoVisible } from "./reglas";

const controladores = new WeakMap<Lienzo, Guardado>();
export const guardadoDe = (l: Lienzo): Guardado | undefined => controladores.get(l);

function decir(texto: string, error: boolean): void {
  window.dispatchEvent(new CustomEvent("sfmap:decir", { detail: { texto, error, manejado: false, origen: "guardado" } }));
}

export function activarGuardado(lienzo: Lienzo, sesion: SesionPagina): () => void {
  let botones = 0;
  const alPuntero = (e: PointerEvent) => { botones = e.buttons; };
  const alSalir = () => { botones = 0; };
  for (const t of ["pointerdown", "pointerup", "pointercancel"] as const) window.addEventListener(t, alPuntero, true);
  window.addEventListener("blur", alSalir);

  let soloLectura = false;
  void biblioteca.rutas().then((r) => { soloLectura = r.soloLectura; }, () => undefined);

  const g = new Guardado(lienzo, sesion, {
    leerVersion: (id) => biblioteca.version(id),
    leerPagina: (id) => biblioteca.abrir(id),
    decir,
    manoOcupada: () => botones !== 0 || lienzo.hayGesto || editorAbierto(lienzo) !== null,
    soloLectura: () => soloLectura,
    cerrarEditor: (guardar) => cerrarEditor(lienzo, guardar),
  });
  controladores.set(lienzo, g);
  Object.assign(window, { __sfmapGuardado: g });
  const quitarAviso = g.alCambiar((i: InfoGuardado) => window.dispatchEvent(new CustomEvent("sfmap:guardado", { detail: i })));

  const quitarAtajos = [
    registrarAtajo({
      id: "guardado:guardar", combo: "Ctrl+S", prioridad: 700, enCampos: true, repetir: false,
      accion: () => { if (editorAbierto(lienzo) !== null) cerrarEditor(lienzo, true); void g.guardarAhora(); },
    }),
    registrarAtajo({
      id: "guardado:recargar", combo: "Ctrl+R", prioridad: 700, enCampos: true, repetir: false,
      accion: () => { void g.recargar(); },
    }),
  ];

  let quitarCierre: (() => void) | null = null;
  let destruido = false;
  void engancharCierre(g).then((q) => { if (destruido) q?.(); else quitarCierre = q; });

  return () => {
    destruido = true;
    for (const q of quitarAtajos) q();
    quitarCierre?.();
    quitarAviso();
    for (const t of ["pointerdown", "pointerup", "pointercancel"] as const) window.removeEventListener(t, alPuntero, true);
    window.removeEventListener("blur", alSalir);
    g.destruir();
    controladores.delete(lienzo);
  };
}

async function engancharCierre(g: Guardado): Promise<(() => void) | null> {
  if (!("__TAURI_INTERNALS__" in window)) return null;
  try {
    return await getCurrentWindow().onCloseRequested(async () => { await g.cerrar(); });
  } catch (e) {
    console.warn("[sfmap] no se pudo enganchar el cierre con espera:", e);
    return null;
  }
}
