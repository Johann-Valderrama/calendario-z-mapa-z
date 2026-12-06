import { el, type Elemento } from "../modelo";
import { pintorDe, registrarGesto, registrarPintor, type Captura, type Gesto, type Pintor } from "../lienzo";
import { temaDe } from "../tema";
import { pintarTextoLigado } from "../pintor-texto";
import { leerEnlace } from "../enlaces";
import { pintarDidactico } from "../piel-didactica";
import { chipsDeVentana, elegirVentana, pintarSensor, pintarVeloVideo, pintarVentanasDeSeccion, ventanaEn } from "../sensores";

export const PRIORIDAD_VENTANAS = 5500;
const LOD_IMAGEN_PX = 28;
const VACIA: Captura = {};

function sinTexto(e: Elemento): Elemento {
  const { text: _, ...resto } = e;
  return resto as Elemento;
}

export function pintorFigura(base: Pintor): Pintor {
  return {
    ...base,
    pintar(ctx, e, info) {
      const t = temaDe(info.tema);
      if (pintarDidactico(ctx, e, t)) {
        if (el.rol(e) === "circulo") pintarTextoLigado(ctx, e, info);
        return;
      }
      if (el.rol(e) !== "sensor") { base.pintar(ctx, e, info); return; }
      base.pintar(ctx, sinTexto(e), info);
      pintarSensor(ctx, e, t);
      pintarTextoLigado(ctx, e, info);
    },
  };
}

export function pintorImagen(base: Pintor): Pintor {
  return {
    ...base,
    pintar(ctx, e, info) {
      base.pintar(ctx, e, info);
      if (info.detalle && el.ancho(e) * info.zoom < LOD_IMAGEN_PX) return;
      if (leerEnlace(typeof e.link === "string" ? e.link : null)?.tipo === "video") pintarVeloVideo(ctx, e, info.zoom);
    },
  };
}

export function pintorSeccion(base: Pintor): Pintor {
  return {
    ...base,
    pintar(ctx, e, info) {
      base.pintar(ctx, e, info);
      pintarVentanasDeSeccion(ctx, e, temaDe(info.tema));
    },
  };
}

export const gestoVentanas: Gesto = {
  id: "pintor-roles:ventanas",
  prioridad: PRIORIDAD_VENTANAS,
  pulsar(ev, l) {
    if (ev.boton !== 0 || ev.mods.shift || l.herramienta !== "seleccionar") return null;
    const banda = l.elementos.find((e) => chipsDeVentana(e).length > 0);
    const v = banda ? ventanaEn(banda, ev.mundo) : null;
    if (!v) return null;
    elegirVentana(v);
    l.redibujar();
    return VACIA;
  },
};

function envolver(tipo: string, con: (base: Pintor) => Pintor): () => void {
  const base = pintorDe(tipo);
  return base ? registrarPintor(tipo, con(base)) : () => undefined;
}

export function activarPintorRoles(): () => void {
  const quitar = [
    envolver("shape", pintorFigura),
    envolver("image", pintorImagen),
    envolver("frame", pintorSeccion),
    registrarGesto(gestoVentanas),
  ];
  return () => { for (const q of quitar) q(); };
}
