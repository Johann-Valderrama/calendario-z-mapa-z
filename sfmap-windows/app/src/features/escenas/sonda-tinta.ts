import type { Lienzo } from "../lienzo";
import type { Elemento, JsonObjeto } from "../modelo";
import type { Entorno } from "../hojas-dev";
import { abajo, arriba, arrastre } from "./conductor";
import { cargar } from "./comun";
import { esperarTrazoReal, lapizRealPedido, unir } from "./lapiz-real";
import { dbl, fijo, traza } from "./traza";

const FIXTURE = "banco/trazos.json";

const lista = (v: unknown): JsonObjeto[] => (Array.isArray(v) ? (v as JsonObjeto[]) : []);
const num = (v: unknown, d: number) => (typeof v === "number" && Number.isFinite(v) ? v : d);

function trazosReales(texto: string): Elemento[] {
  let j: JsonObjeto;
  try { j = JSON.parse(texto) as JsonObjeto; } catch { return []; }
  const completo = lista(j.casos).find((c) => c.nombre === "real-completo");
  return lista(completo?.trazos).map((t, i) => ({
    id: `ink-sonda-${i}`, type: "ink", x: num(t.x, 0), y: num(t.y, 0), size: num(t.size, 4), highlighter: t.highlighter === true,
    updatedAt: i,
    points: lista(t.puntos).map((q) => ({ x: num(q.x, 0), y: num(q.y, 0), pressure: num(q.pressure, 0.5) })),
  }));
}

function cuenta(v: number[]): string {
  const s = [...v].sort((a, b) => a - b);
  const q = (f: number) => s[Math.min(s.length - 1, Math.trunc(f * s.length))];
  const media = v.reduce((a, b) => a + b, 0) / v.length;
  return `n=${v.length} media=${fijo(media, 2)} p50=${fijo(q(0.5), 2)} p95=${fijo(q(0.95), 2)} max=${fijo(s[s.length - 1], 2)} ms`
    + ` · peor caso ${fijo(1000 / Math.max(0.001, q(0.95)), 0)} fps`;
}

export async function sondaDeTinta(l: Lienzo, entorno: Entorno): Promise<void> {
  const cwd = await entorno.cwd().catch(() => "");
  const texto = await entorno.leerTexto(cwd ? unir(cwd, FIXTURE) : FIXTURE).catch(() => "");
  const reales = trazosReales(texto);
  if (reales.length) {
    cargar(l, reales);
    l.camara.poner({ x: 320, y: 300, zoom: 1 });
  }
  l.ponerHerramienta("pen");
  l.cuadro();

  const msPagina: number[] = [];
  for (let i = 0; i < 20; i++) {
    const t0 = performance.now();
    l.cuadro();
    msPagina.push(performance.now() - t0);
  }

  const n = 600;
  const punto = (i: number) => { const t = i / (n - 1); return { x: 120 + 900 * t, y: 420 + 200 * Math.sin(t * 9) }; };
  const presion = (i: number) => 0.15 + 0.4 * Math.abs(Math.sin(i / 60));
  const msTrazo: number[] = [];
  const real = await lapizRealPedido(entorno);
  if (real) await esperarTrazoReal(l);
  else {
    abajo(l, punto(0), {}, presion(0));
    for (let i = 1; i < n; i++) {
      const t0 = performance.now();
      arrastre(l, punto(i), {}, presion(i));
      l.cuadro();
      msTrazo.push(performance.now() - t0);
    }
    arriba(l, punto(n - 1));
  }
  l.cuadro();

  const tmp = await entorno.temporal().catch(() => "");
  const nuevo = [...l.elementos].reverse().find((e) => e.type === "ink" && String(e.id).startsWith("ink-"));
  if (nuevo && !String(nuevo.id).startsWith("ink-sonda")) {
    const ruta = unir(tmp, "trazo-sfmap.json");
    const datos = new TextEncoder().encode(JSON.stringify(nuevo));
    const escrito = tmp ? await entorno.escribir(ruta, datos).then(() => true, () => false) : false;
    if (escrito) traza(`SONDA_TINTA volcado ${ruta} · ${datos.length} bytes · ${lista(nuevo.points).length} puntos`);
  }
  traza(`SONDA_TINTA pagina-quieta (32 trazos guardados) · ${cuenta(msPagina)}`);
  if (msTrazo.length) {
    traza(`SONDA_TINTA trazo-en-vivo (hasta 600 muestras) · ${cuenta(msTrazo)}`);
    traza(`SONDA_TINTA ultimas-100-muestras · ${cuenta(msTrazo.slice(-100))}`);
  }
  traza(`SONDA_TINTA elementos=${l.elementos.length} zoom=${dbl(l.camara.zoom)}`);

  const png = await new Promise<Blob | null>((r) => l.canvas.toBlob(r, "image/png"));
  if (png && tmp) {
    const ruta = unir(tmp, "sfmap-tinta-app.png");
    if (await entorno.escribir(ruta, new Uint8Array(await png.arrayBuffer())).then(() => true, () => false)) {
      traza(`SONDA_TINTA foto ${ruta} ${l.canvas.width}x${l.canvas.height}`);
    }
  }
}
