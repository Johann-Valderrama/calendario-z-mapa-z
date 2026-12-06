import {
  caja, contiene, pintorDe, registrarGesto, registrarPintor, type Gesto, type InfoPintado, type Lienzo, type Pintor, type Punto,
} from "../lienzo";
import { lazoVivo } from "../lazo";
import { el, type Elemento } from "../modelo";
import { temaDe } from "../tema";
import { poner, senalar, senaladoDe, valor } from "./estado";
import { esMecanismo, inicial, puntoEn, tipoMecanismo, valorEn, zonaDial } from "./mecanismo";
import { pintarMecanismo } from "./pintor";

export * from "./mecanismo";
export { valor, poner, senalar, senaladoDe, limpiar } from "./estado";
export { pintarMecanismo, tonos, type Vivo } from "./pintor";

export const PRIORIDAD_DIAL = 5400;
export const PRIORIDAD_GRAFICA = 10500;
export const TIPOS_CON_MECANISMO = ["shape", "text", "ink", "table", "code", "image", "embed"] as const;
export const TIPOS_CON_MECANISMO_ENCIMA = ["frame", "connector"] as const;

const escalaSombra = (ctx: CanvasRenderingContext2D, zoom: number) => {
  const m = ctx.getTransform();
  return zoom > 0 ? Math.hypot(m.a, m.b) / zoom : 1;
};

const vivoDe = (ctx: CanvasRenderingContext2D, e: Elemento, info: InfoPintado, l?: Lienzo) => info.exportando
  ? { valor: inicial(e), senalado: null, escalaSombra: escalaSombra(ctx, info.zoom) }
  : { valor: valor(e), senalado: senaladoDe(e), escalaSombra: escalaSombra(ctx, info.zoom),
    lazo: l && tipoMecanismo(e) === "lazo" ? lazoVivo(l, e) : undefined };

export function pintorConMecanismo(base: Pintor, l?: Lienzo): Pintor {
  return {
    ...base,
    pintar(ctx, e, info) {
      if (!esMecanismo(e) || !pintarMecanismo(ctx, e, temaDe(info.tema), vivoDe(ctx, e, info, l))) base.pintar(ctx, e, info);
    },
  };
}

export function pintorConMecanismoEncima(base: Pintor, l?: Lienzo): Pintor {
  return {
    ...base,
    pintarEnContenido(ctx, e, info) {
      if (esMecanismo(e)) pintarMecanismo(ctx, e, temaDe(info.tema), vivoDe(ctx, e, info, l));
    },
  };
}

export function moverDial(l: Lienzo, e: Elemento, w: Punto): void {
  const v = poner(el.id(e), valorEn(e, w));
  if (tipoMecanismo(e) === "lazo") lazoVivo(l, e).referencia = v;
  l.redibujar();
}

export const gestoDial: Gesto = {
  id: "mecanismos:dial",
  prioridad: PRIORIDAD_DIAL,
  pulsar(ev, l) {
    if (ev.boton !== 0 || ev.mods.shift || l.herramienta !== "seleccionar") return null;
    const e = [...l.elementos].reverse().find((x) => esMecanismo(x) && !el.bloqueado(x) && contiene(zonaDial(x), ev.mundo));
    if (!e) return null;
    const id = el.id(e);
    moverDial(l, e, ev.mundo);
    return {
      mover(m, lz) {
        const actual = lz.porId(id);
        if (actual) moverDial(lz, actual, m.mundo);
      },
    };
  },
};

export function senalarGrafica(l: Lienzo, w: Punto): void {
  const g = [...l.elementos].reverse().find((x) => esMecanismo(x) && tipoMecanismo(x) === "grafica" && contiene(caja(x), w));
  const i = g ? puntoEn(g, w) : null;
  if (senalar(i === null || !g ? null : el.id(g), i)) l.redibujar();
}

export const gestoGrafica: Gesto = {
  id: "mecanismos:grafica",
  prioridad: PRIORIDAD_GRAFICA,
  sobrevolar(ev, l) { senalarGrafica(l, ev.mundo); return null; },
  pulsar(ev, l) { senalarGrafica(l, ev.mundo); return null; },
};

export function activarMecanismos(lienzo: Lienzo): () => void {
  const quitar: (() => void)[] = [];
  for (const tipo of TIPOS_CON_MECANISMO) {
    const base = pintorDe(tipo);
    if (base) quitar.push(registrarPintor(tipo, pintorConMecanismo(base, lienzo)));
  }
  for (const tipo of TIPOS_CON_MECANISMO_ENCIMA) {
    const base = pintorDe(tipo);
    if (base) quitar.push(registrarPintor(tipo, pintorConMecanismoEncima(base, lienzo)));
  }
  quitar.push(registrarGesto(gestoDial), registrarGesto(gestoGrafica));
  return () => { for (const q of quitar) q(); };
}
