import type { Punto, Rect } from "../lienzo";


export interface Obstaculo { id: string; caja: Rect; pieAlto: number }

export const SALIDA = 14;
export const MARGEN_ZONA = 240;

export const redondear = (v: number): number => (v < 0 ? -Math.round(-v) : Math.round(v));

const maxX = (r: Rect) => r.x + r.width;
const maxY = (r: Rect) => r.y + r.height;
const midX = (r: Rect) => r.x + r.width / 2;
const midY = (r: Rect) => r.y + r.height / 2;

export function bocaDelLado(o: Obstaculo, lado: string, holgura: number): Punto {
  const b = o.caja;
  switch (lado) {
    case "e": return { x: maxX(b) + holgura, y: redondear(midY(b)) };
    case "w": return { x: b.x - holgura, y: redondear(midY(b)) };
    case "n": return { x: redondear(midX(b)), y: b.y - holgura };
    default: return { x: redondear(midX(b)), y: maxY(b) + o.pieAlto + holgura };
  }
}

export function ladoElegido(o: Obstaculo, p: Punto, lado?: string | null): string {
  if (lado != null) return lado;
  const b = o.caja;
  const dx = p.x - midX(b), dy = p.y - midY(b);
  if (Math.abs(dx) * b.height > Math.abs(dy) * b.width) return dx > 0 ? "e" : "w";
  return dy > 0 ? "s" : "n";
}

export const anclaje = (o: Obstaculo, p: Punto, holgura: number, lado?: string | null): Punto =>
  bocaDelLado(o, ladoElegido(o, p, lado), holgura);

export function normal(lado: string): Punto {
  switch (lado) {
    case "e": return { x: 1, y: 0 };
    case "w": return { x: -1, y: 0 };
    case "n": return { x: 0, y: -1 };
    default: return { x: 0, y: 1 };
  }
}

export function ladoIntencional(o: Obstaculo, p: Punto): string | null {
  const b = o.caja;
  if (!(b.width > 0 && b.height > 0)) return null;
  const nx = (p.x - midX(b)) / (b.width / 2);
  const ny = (p.y - midY(b)) / (b.height / 2);
  if (!(Math.max(Math.abs(nx), Math.abs(ny)) >= 0.5)) return null;
  if (Math.abs(nx) >= Math.abs(ny)) return nx > 0 ? "e" : "w";
  return ny > 0 ? "s" : "n";
}

export function ladoMasCercano(o: Obstaculo, p: Punto): string {
  const b = o.caja;
  const dx = p.x - midX(b), dy = p.y - midY(b);
  if (Math.abs(dx) * b.height > Math.abs(dy) * b.width) return dx > 0 ? "e" : "w";
  return dy > 0 ? "s" : "n";
}

export function pegarALosBordes(ruta: readonly Punto[], a: Obstaculo, b: Obstaculo, ladoA: string, ladoB: string): Punto[] {
  if (ruta.length < 2) return [...ruta];
  const inicio = bocaDelLado(a, ladoA, 0);
  const fin = bocaDelLado(b, ladoB, 0);
  const out: Punto[] = [inicio];
  const empujar = (p: Punto) => {
    const u = out[out.length - 1];
    if (Math.abs(u.x - p.x) > 0.5 || Math.abs(u.y - p.y) > 0.5) out.push(p);
  };
  for (const p of ruta) empujar(p);
  empujar(fin);
  return out.length >= 2 ? colapsarColineales(out) : [inicio, fin];
}

export function colapsarColineales(pts: readonly Punto[]): Punto[] {
  const out: Punto[] = [];
  for (const p of pts) {
    const n = out.length;
    if (n >= 2) {
      const x = out[n - 2], y = out[n - 1];
      if ((Math.abs(x.x - y.x) < 0.5 && Math.abs(y.x - p.x) < 0.5)
        || (Math.abs(x.y - y.y) < 0.5 && Math.abs(y.y - p.y) < 0.5)) { out[n - 1] = p; continue; }
    }
    out.push(p);
  }
  return out;
}

const margen = (o: Obstaculo, holgura: number, propias: ReadonlySet<string>) => (propias.has(o.id) ? 0 : holgura);

function cruza(rx0: number, ry0: number, rx1: number, ry1: number, c: Rect, m: number): boolean {
  const cx0 = c.x - m, cy0 = c.y - m, cx1 = c.x + c.width + m, cy1 = c.y + c.height + m;
  return rx0 < cx1 - 0.5 && rx1 > cx0 + 0.5 && ry0 < cy1 - 0.5 && ry1 > cy0 + 0.5;
}

function bloqueado(p: Punto, obs: readonly Obstaculo[], holgura: number, propias: ReadonlySet<string>): boolean {
  for (const o of obs) if (cruza(p.x, p.y, p.x, p.y, o.caja, margen(o, holgura, propias))) return true;
  return false;
}

function segmentoBloqueado(a: Punto, b: Punto, obs: readonly Obstaculo[], holgura: number, propias: ReadonlySet<string>): boolean {
  const x0 = Math.min(a.x, b.x), y0 = Math.min(a.y, b.y);
  const x1 = x0 + Math.abs(b.x - a.x), y1 = y0 + Math.abs(b.y - a.y);
  for (const o of obs) if (cruza(x0, y0, x1, y1, o.caja, margen(o, holgura, propias))) return true;
  return false;
}

const unicosOrdenados = (xs: readonly number[]): number[] => [...new Set(xs.map(redondear))].sort((p, q) => p - q);

function intersecta(a: Rect, b: Rect): boolean {
  if (a.width <= 0 || a.height <= 0 || b.width <= 0 || b.height <= 0) return false;
  return a.x < b.x + b.width && b.x < a.x + a.width && a.y < b.y + b.height && b.y < a.y + a.height;
}
function unir(a: Rect, b: Rect): Rect {
  const x = Math.min(a.x, b.x), y = Math.min(a.y, b.y);
  return { x, y, width: Math.max(maxX(a), maxX(b)) - x, height: Math.max(maxY(a), maxY(b)) - y };
}

export interface OpcionesOrtogonal {
  ladoA?: string | null;
  ladoB?: string | null;
  holgura?: number;
  penalizacionGiro?: number;
  maxNodos?: number;
}

interface Item { xi: number; yi: number; dir: number; f: number }

export function ortogonal(desde: Obstaculo, hasta: Obstaculo, obsTodos: readonly Obstaculo[], op: OpcionesOrtogonal = {}): Punto[] | null {
  const holgura = op.holgura ?? 14, penalizacionGiro = op.penalizacionGiro ?? 30, maxNodos = op.maxNodos ?? 20000;
  const propias = new Set([desde.id, hasta.id]);
  const r = unir(desde.caja, hasta.caja);
  const zona: Rect = { x: r.x - MARGEN_ZONA, y: r.y - MARGEN_ZONA, width: r.width + 2 * MARGEN_ZONA, height: r.height + 2 * MARGEN_ZONA };
  const obs = obsTodos.filter((o) => intersecta(o.caja, zona) || propias.has(o.id));
  const lA = op.ladoA ?? ladoElegido(desde, { x: midX(hasta.caja), y: midY(hasta.caja) });
  const lB = op.ladoB ?? ladoElegido(hasta, { x: midX(desde.caja), y: midY(desde.caja) });
  const inicio = bocaDelLado(desde, lA, holgura);
  const meta = bocaDelLado(hasta, lB, holgura);

  const xs: number[] = [inicio.x, meta.x], ys: number[] = [inicio.y, meta.y];
  for (const o of obs) {
    xs.push(o.caja.x - holgura, maxX(o.caja) + holgura, midX(o.caja));
    ys.push(o.caja.y - holgura, maxY(o.caja) + holgura, midY(o.caja));
  }
  const conMedios = (arr: number[]): number[] => {
    const out = [...arr];
    for (let i = 0; i < Math.max(0, arr.length - 1); i++) out.push(redondear((arr[i] + arr[i + 1]) / 2));
    return unicosOrdenados(out);
  };
  const gx = conMedios(unicosOrdenados(xs)), gy = conMedios(unicosOrdenados(ys));
  const sx = gx.indexOf(redondear(inicio.x)), sy = gy.indexOf(redondear(inicio.y));
  const tx = gx.indexOf(redondear(meta.x)), ty = gy.indexOf(redondear(meta.y));
  if (sx < 0 || sy < 0 || tx < 0 || ty < 0) return null;

  const ancho = gx.length;
  const llave = (xi: number, yi: number, dir: number) => (yi * ancho + xi) * 5 + dir;
  const casillas = gx.length * gy.length;
  if (casillas * 5 > 1_200_000) return null;
  const g = new Float64Array(casillas * 5).fill(Infinity);
  const vino = new Int32Array(casillas * 5).fill(-1);
  g[llave(sx, sy, 0)] = 0;
  const h = (xi: number, yi: number) => Math.abs(gx[xi] - meta.x) + Math.abs(gy[yi] - meta.y);

  const abierta = new MonticuloMin<Item>({ xi: sx, yi: sy, dir: 0, f: h(sx, sy) }, (p, q) => p.f < q.f);
  const DIRS: readonly (readonly [number, number])[] = [[1, 0], [-1, 0], [0, 1], [0, -1]];
  let explorados = 0;

  for (let cur = abierta.sacar(); cur !== undefined; cur = abierta.sacar()) {
    explorados += 1;
    if (explorados > maxNodos) return null;
    if (cur.xi === tx && cur.yi === ty) {
      const camino: Punto[] = [];
      let k = llave(cur.xi, cur.yi, cur.dir);
      for (;;) {
        const nodo = Math.trunc(k / 5);
        camino.push({ x: gx[nodo % ancho], y: gy[Math.trunc(nodo / ancho)] });
        const prev = vino[k];
        if (prev < 0) break;
        k = prev;
      }
      camino.reverse();
      const simple: Punto[] = [];
      for (const p of camino) {
        const n = simple.length;
        if (n >= 2) {
          const a = simple[n - 2], b = simple[n - 1];
          if ((a.x === b.x && b.x === p.x) || (a.y === b.y && b.y === p.y)) { simple[n - 1] = p; continue; }
        }
        if (n === 0 || simple[n - 1].x !== p.x || simple[n - 1].y !== p.y) simple.push(p);
      }
      return [inicio, ...simple, meta];
    }

    const curK = llave(cur.xi, cur.yi, cur.dir);
    const curG = g[curK];
    for (let di = 0; di < DIRS.length; di++) {
      const d = DIRS[di];
      const nx = cur.xi + d[0], ny = cur.yi + d[1];
      if (!(nx >= 0 && ny >= 0 && nx < gx.length && ny < gy.length)) continue;
      const a = { x: gx[cur.xi], y: gy[cur.yi] };
      const b = { x: gx[nx], y: gy[ny] };
      if (bloqueado(b, obs, holgura, propias)) continue;
      if (segmentoBloqueado(a, b, obs, holgura, propias)) continue;
      const dir = di + 1;
      const recorrido = Math.abs(b.x - a.x) + Math.abs(b.y - a.y);
      const giro = cur.dir !== 0 && cur.dir !== dir ? penalizacionGiro : 0;
      const costo = recorrido + giro;
      const nk = llave(nx, ny, dir);
      const tentativo = curG + costo;
      if (tentativo < g[nk]) {
        g[nk] = tentativo;
        vino[nk] = curK;
        abierta.meter({ xi: nx, yi: ny, dir, f: tentativo + h(nx, ny) });
      }
    }
  }
  return null;
}

export class MonticuloMin<T> {
  private v: T[];
  constructor(primero: T, private readonly menor: (a: T, b: T) => boolean) { this.v = [primero]; }
  get vacio(): boolean { return this.v.length === 0; }
  get cuenta(): number { return this.v.length; }
  meter(x: T): void {
    const v = this.v;
    v.push(x);
    let i = v.length - 1;
    while (i > 0) {
      const p = Math.trunc((i - 1) / 2);
      if (!this.menor(v[i], v[p])) break;
      [v[i], v[p]] = [v[p], v[i]]; i = p;
    }
  }
  sacar(): T | undefined {
    const v = this.v;
    if (v.length === 0) return undefined;
    const cima = v[0];
    const ultimo = v.pop() as T;
    if (v.length === 0) return cima;
    v[0] = ultimo;
    let i = 0;
    for (;;) {
      const iz = 2 * i + 1, de = 2 * i + 2;
      let m = i;
      if (iz < v.length && this.menor(v[iz], v[m])) m = iz;
      if (de < v.length && this.menor(v[de], v[m])) m = de;
      if (m === i) break;
      [v[i], v[m]] = [v[m], v[i]]; i = m;
    }
    return cima;
  }
}
