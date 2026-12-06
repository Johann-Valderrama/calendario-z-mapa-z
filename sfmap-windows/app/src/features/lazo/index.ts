import { contiene, registrarGesto, type Lienzo } from "../lienzo";
import { el, type Elemento } from "../modelo";
import { arrancar, avanzar, esLazo, inicial, nuevoVivo, reiniciar, zonaCorrer, zonaRegreso, zonaReiniciar, type Vivo } from "./lazo";

export * from "./lazo";
export { pintarLazo, mensaje, porCiento, rotuloCorrer, rotuloRegreso, rotuloCurva, type Tonos } from "./pintor";

export const PRIORIDAD_LAZO = 5500;

interface Estado { vivos: Map<string, Vivo>; reloj: number; ultimo: number }
const estados = new WeakMap<Lienzo, Estado>();
const estadoDe = (l: Lienzo): Estado => {
  let s = estados.get(l);
  if (!s) estados.set(l, (s = { vivos: new Map(), reloj: 0, ultimo: 0 }));
  return s;
};

export function lazoVivo(l: Lienzo, e: Elemento): Vivo {
  const s = estadoDe(l), id = el.id(e);
  let v = s.vivos.get(id);
  if (!v) s.vivos.set(id, (v = nuevoVivo(inicial(e))));
  return v;
}

export function tickLazos(l: Lienzo, dt: number): boolean {
  let vivo = false;
  for (const v of estadoDe(l).vivos.values()) if (v.corriendo) { avanzar(v, dt); vivo ||= v.corriendo; }
  l.redibujar();
  return vivo;
}

function arrancarReloj(l: Lienzo) {
  const s = estadoDe(l);
  if (s.reloj) cancelAnimationFrame(s.reloj);
  s.ultimo = performance.now();
  const latido = (ahora: number) => {
    const dt = Math.min(0.1, (ahora - s.ultimo) / 1000);
    s.ultimo = ahora;
    s.reloj = tickLazos(l, dt) ? requestAnimationFrame(latido) : 0;
  };
  s.reloj = requestAnimationFrame(latido);
  l.redibujar();
}

export function correr(l: Lienzo, e: Elemento): void {
  const v = lazoVivo(l, e);
  if (v.corriendo) return;
  arrancar(v); arrancarReloj(l);
}
export function alternarRegreso(l: Lienzo, e: Elemento): void {
  const v = lazoVivo(l, e);
  if (v.corriendo) return;
  v.regreso = !v.regreso; reiniciar(v);
}
export function reiniciarLazo(l: Lienzo, e: Elemento): void {
  const v = lazoVivo(l, e);
  if (v.corriendo) return;
  reiniciar(v);
}

export function activarLazo(lienzo: Lienzo): () => void {
  const quitar = [
    registrarGesto({
      id: "lazo:botones", prioridad: PRIORIDAD_LAZO,
      pulsar(ev, l) {
        if (ev.boton !== 0 || ev.mods.shift || l.herramienta !== "seleccionar") return null;
        const w = ev.mundo;
        const e = [...l.elementos].reverse().find((x) => esLazo(x) && !el.bloqueado(x)
          && (contiene(zonaCorrer(x), w) || contiene(zonaRegreso(x), w) || contiene(zonaReiniciar(x), w)));
        if (!e) return null;
        if (contiene(zonaCorrer(e), w)) correr(l, e);
        else if (contiene(zonaRegreso(e), w)) alternarRegreso(l, e);
        else reiniciarLazo(l, e);
        l.redibujar();
        return {};
      },
    }),
    lienzo.on("pagina", (recarga) => { if (!recarga) { const s = estadoDe(lienzo); s.vivos.clear(); if (s.reloj) cancelAnimationFrame(s.reloj); s.reloj = 0; } }),
  ];
  return () => { for (const q of quitar) q(); };
}
