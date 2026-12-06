
const REF_2001_MS = 978_307_200_000;
const exactos = new WeakMap<Date, { ms: number; seg: number }>();

export function desde2001(seg: number): Date {
  const ms = Math.round(seg * 1000) + REF_2001_MS;
  const d = new Date(ms);
  if ((ms - REF_2001_MS) / 1000 !== seg) exactos.set(d, { ms, seg });
  return d;
}

export function a2001(d: Date): number {
  const ms = d.getTime();
  const e = exactos.get(d);
  if (e && e.ms === ms) return e.seg;
  return (ms - REF_2001_MS) / 1000;
}
