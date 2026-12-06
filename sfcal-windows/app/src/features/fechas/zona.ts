
export interface Partes {
  y: number; mo: number; d: number; h: number; mi: number; s: number;
  dow: number;
}

const formatos = new Map<string, Intl.DateTimeFormat>();

function formato(zona: string): Intl.DateTimeFormat {
  let f = formatos.get(zona);
  if (!f) {
    f = new Intl.DateTimeFormat("en-US", {
      timeZone: zona, hourCycle: "h23",
      year: "numeric", month: "numeric", day: "numeric", hour: "numeric", minute: "numeric", second: "numeric",
    });
    formatos.set(zona, f);
  }
  return f;
}

export function desfase(ms: number, zona: string): number {
  const seg = Math.floor(ms / 1000) * 1000;
  const p: Record<string, number> = {};
  for (const x of formato(zona).formatToParts(new Date(seg))) if (x.type !== "literal") p[x.type] = Number(x.value);
  return Date.UTC(p.year, p.month - 1, p.day, p.hour, p.minute, p.second) - seg;
}

export function partes(ms: number, zona: string): Partes {
  const seg = Math.floor(ms / 1000) * 1000;
  const u = new Date(seg + desfase(seg, zona));
  return {
    y: u.getUTCFullYear(), mo: u.getUTCMonth() + 1, d: u.getUTCDate(),
    h: u.getUTCHours(), mi: u.getUTCMinutes(), s: u.getUTCSeconds(), dow: u.getUTCDay(),
  };
}

const DIA = 86_400_000;

export function aInstante(y: number, mo: number, d: number, h: number, mi: number, s: number, zona: string): number {
  const objetivo = Date.UTC(y, mo - 1, d, h, mi, s);
  const antes = desfase(objetivo - DIA, zona);
  const despues = desfase(objetivo + DIA, zona);
  const validos: number[] = [];
  for (const o of new Set([antes, despues])) {
    const t = objetivo - o;
    if (desfase(t, zona) === o) validos.push(t);
  }
  if (validos.length > 0) return Math.min(...validos);
  return objetivo - antes;
}

export function diasDelMes(y: number, mo: number): number {
  return new Date(Date.UTC(y, mo, 0)).getUTCDate();
}
