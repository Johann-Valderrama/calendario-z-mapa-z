import { invoke } from "@tauri-apps/api/core";
import { herramientaDe, registrarGesto, type Captura, type Lienzo } from "../lienzo";
import { SUPERPOSICION_TINTA_EN_VIVO, ajustesTinta, alCambiarTinta, terminarTrazo } from "../herramientas";
import { esMac } from "../plataforma";
import { temaDe } from "../tema";
import type { PuntoTinta } from "../tinta";

const DE_TRAZO: ReadonlySet<string> = new Set(["pen", "highlighter"]);

const nativa = (): boolean => esMac() && typeof window !== "undefined" && "__TAURI_INTERNALS__" in window;

export function colorRgba(css: string): [number, number, number, number] {
  const h = /^#([0-9a-f]{3}|[0-9a-f]{6}|[0-9a-f]{8})$/i.exec(css.trim())?.[1];
  if (h) {
    const d = h.length === 3 ? [...h].map((c) => c + c).join("") : h;
    const v = [0, 2, 4, 6].map((i) => (i < d.length ? parseInt(d.slice(i, i + 2), 16) / 255 : 1));
    return [v[0], v[1], v[2], v[3]];
  }
  const n = css.match(/[\d.]+/g)?.map(Number) ?? [];
  return n.length >= 3 ? [n[0] / 255, n[1] / 255, n[2] / 255, n[3] ?? 1] : [0, 0, 0, 1];
}

function trazoDe(l: Lienzo, marcador: boolean) {
  const aj = ajustesTinta();
  const r = l.canvas.getBoundingClientRect();
  const { x, y, zoom, ancho, alto } = l.camara;
  return {
    grosor: aj.grosor, marcador, color: colorRgba(aj.color ?? temaDe(l.tema).tinta),
    camara: { x, y, zoom, ancho, alto }, origen: [r.left, r.top],
  };
}

let ultimoTrazo = 0;

function capturaNativa(l: Lienzo, marcador: boolean): Captura {
  const aj = ajustesTinta();
  const mio = ++ultimoTrazo;
  l.abrirGesto();
  void invoke("tinta_mac_confirmar", { trazo: trazoDe(l, marcador) });
  return {
    mover() {},
    soltar() {
      void invoke<PuntoTinta[]>("tinta_mac_terminar")
        .then((pts) => { terminarTrazo(l, pts, aj, marcador); })
        .catch(() => null)
        .finally(() => {
          l.cerrarGesto("dibujar");
          requestAnimationFrame(() => requestAnimationFrame(() => { if (mio === ultimoTrazo) void invoke("tinta_mac_ocultar"); }));
        });
    },
    cancelar() { void invoke("tinta_mac_cancelar"); },
  };
}

export function tintaViva(l: Lienzo): () => void {
  let confirmado = false;
  let cuadro = 0;
  const armar = () => {
    if (!nativa()) return;
    const h = l.herramienta;
    void invoke("tinta_mac_armar", { trazo: DE_TRAZO.has(h) ? trazoDe(l, h === "highlighter") : null });
  };
  const armarPorCuadro = () => {
    if (!nativa() || cuadro) return;
    cuadro = requestAnimationFrame(() => { cuadro = 0; armar(); });
  };
  const rechazar = () => {
    if (!confirmado) void invoke("tinta_mac_rechazar");
    confirmado = false;
  };
  const rechazarTrasPulsar = () => { setTimeout(rechazar, 0); };
  const quitar = [
    l.on("herramienta", armar),
    l.on("camara", armarPorCuadro),
    l.on("tema", armarPorCuadro),
    alCambiarTinta(armar),
    registrarGesto({
      id: "tinta-entrada:vivo", prioridad: 1,
      pulsar(ev, lz) {
        if (!esMac() || !DE_TRAZO.has(lz.herramienta)) return null;
        if (nativa()) {
          if (ev.boton !== 0) return null;
          confirmado = true;
          return capturaNativa(lz, lz.herramienta === "highlighter");
        }
        const c = herramientaDe(lz.herramienta)?.pulsar?.(ev, lz);
        return c ? { ...c, vivo: SUPERPOSICION_TINTA_EN_VIVO } : c;
      },
    }),
  ];
  if (nativa()) {
    armar();
    window.addEventListener("pointerdown", rechazarTrasPulsar, true);
    quitar.push(() => {
      window.removeEventListener("pointerdown", rechazarTrasPulsar, true);
      if (cuadro) cancelAnimationFrame(cuadro);
      void invoke("tinta_mac_armar", { trazo: null });
    });
  }
  return () => { for (const q of quitar) q(); };
}
