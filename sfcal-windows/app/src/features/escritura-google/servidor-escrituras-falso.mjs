import { calendariosDeCache, crearServidorGoogleFalso, geventosDeCache } from '../sync-google/servidor-google-falso.mjs';

export { calendariosDeCache, geventosDeCache };

const errorGoogle = (code, reason, message, domain = 'global') => ({ error: { errors: [{ domain, reason, message }], code, message } });
export const ERRORES = {
  401: () => ({ estado: 401, cuerpo: errorGoogle(401, 'authError', 'Request had invalid authentication credentials.') }),
  404: () => ({ estado: 404, cuerpo: errorGoogle(404, 'notFound', 'Not Found') }),
  403: () => ({ estado: 403, cuerpo: errorGoogle(403, 'requiredAccessLevel', 'You need to have writer access to this calendar.', 'calendar') }),
  410: () => ({ estado: 410, cuerpo: errorGoogle(410, 'deleted', 'Resource has been deleted') }),
  instancia: () => ({ estado: 400, cuerpo: errorGoogle(400, 'cannotChangeOrganizerOfInstance', 'Cannot change the organizer of an instance.', 'calendar') }),
  json: () => ({ estado: 400, cuerpo: errorGoogle(400, 'parseError', 'Parse Error') }),
  tipoMezclado: (cual) => ({ estado: 400, cuerpo: errorGoogle(400, 'invalid', `Invalid ${cual} time.`) }),
  sinHora: (cual) => ({ estado: 400, cuerpo: errorGoogle(400, 'required', `Missing ${cual} time.`) }),
  duplicado: () => ({ estado: 409, cuerpo: errorGoogle(409, 'duplicate', 'The requested identifier already exists.') }),
  idInvalido: () => ({ estado: 400, cuerpo: errorGoogle(400, 'invalid', 'Invalid resource id value.') }),
};

const ALFABETO = '0123456789abcdefghijklmnopqrstuv';
const idNuevo = () => Array.from({ length: 26 }, () => ALFABETO[Math.floor(Math.random() * 32)]).join('');
const etagNuevo = () => `"${Date.now()}${Math.floor(Math.random() * 1000)}"`;
const ahoraIso = () => new Date().toISOString();

function desfase(ms, tz) {
  const n = new Intl.DateTimeFormat('en-US', { timeZone: tz, timeZoneName: 'longOffset' }).formatToParts(new Date(ms)).find((x) => x.type === 'timeZoneName')?.value ?? 'GMT';
  const m = /GMT([+-])(\d{2}):(\d{2})/.exec(n);
  return m ? (m[1] === '-' ? -1 : 1) * (Number(m[2]) * 60 + Number(m[3])) : 0;
}

function conDesfase(ms, tz) {
  const off = desfase(ms, tz);
  const local = new Date(ms + off * 60_000).toISOString().slice(0, 19);
  if (off === 0) return `${local}Z`;
  const a = Math.abs(off);
  return `${local}${off < 0 ? '-' : '+'}${String(Math.floor(a / 60)).padStart(2, '0')}:${String(a % 60).padStart(2, '0')}`;
}

function aRespuesta(t) {
  if (!t || typeof t !== 'object') return null;
  if (typeof t.dateTime === 'string') {
    const ms = Date.parse(t.dateTime);
    if (Number.isNaN(ms)) return null;
    return { dateTime: conDesfase(ms, t.timeZone ?? 'UTC'), ...(t.timeZone ? { timeZone: t.timeZone } : {}) };
  }
  if (typeof t.date === 'string') return { date: t.date };
  return null;
}

const DIAS = { SU: 0, MO: 1, TU: 2, WE: 3, TH: 4, FR: 5, SA: 6 };
const dia0 = (s) => Date.UTC(Number(s.slice(0, 4)), Number(s.slice(5, 7)) - 1, Number(s.slice(8, 10)));
const aFecha = (ms) => new Date(ms).toISOString().slice(0, 10);

function fechasDeSerie(regla, inicio) {
  const r = Object.fromEntries(regla.replace(/^RRULE:/, '').split(';').map((x) => x.split('=')));
  const intervalo = Number(r.INTERVAL ?? 1);
  const cuenta = r.COUNT ? Number(r.COUNT) : Infinity;
  const hasta = r.UNTIL ? dia0(`${r.UNTIL.slice(0, 4)}-${r.UNTIL.slice(4, 6)}-${r.UNTIL.slice(6, 8)}`) : Infinity;
  const tope = inicio + 400 * 86_400_000;
  const out = [];
  const meter = (d) => { if (d >= inicio && d <= hasta && d <= tope && out.length < cuenta) out.push(d); };
  const ini = new Date(inicio);
  if (r.FREQ === 'DAILY') {
    for (let d = inicio; d <= tope && out.length < cuenta; d += intervalo * 86_400_000) meter(d);
  } else if (r.FREQ === 'WEEKLY') {
    const dias = (r.BYDAY ? r.BYDAY.split(',').map((x) => DIAS[x]) : [ini.getUTCDay()]).sort((a, b) => ((a + 6) % 7) - ((b + 6) % 7));
    const lunes = inicio - ((ini.getUTCDay() + 6) % 7) * 86_400_000;
    for (let s = lunes; s <= tope && out.length < cuenta; s += intervalo * 7 * 86_400_000) {
      for (const dw of dias) meter(s + ((dw + 6) % 7) * 86_400_000);
    }
  } else if (r.FREQ === 'MONTHLY' || r.FREQ === 'YEARLY') {
    const paso = r.FREQ === 'MONTHLY' ? intervalo : 12 * intervalo;
    for (let k = 0; out.length < cuenta; k += paso) {
      const d = Date.UTC(ini.getUTCFullYear(), ini.getUTCMonth() + k, ini.getUTCDate());
      if (d > tope) break;
      if (new Date(d).getUTCDate() === ini.getUTCDate()) meter(d);
    }
  }
  return out;
}

function instancias(maestro) {
  const { recurrence, ...base } = maestro;
  const regla = (recurrence ?? []).find((x) => x.startsWith('RRULE:'));
  if (!regla) return [];
  if (maestro.start.date) {
    const ini = dia0(maestro.start.date), dur = dia0(maestro.end.date) - ini;
    return fechasDeSerie(regla, ini).map((d) => ({
      ...base, id: `${maestro.id}_${aFecha(d).replace(/-/g, '')}`, recurringEventId: maestro.id,
      start: { date: aFecha(d) }, end: { date: aFecha(d + dur) }, originalStartTime: { date: aFecha(d) },
    }));
  }
  const tz = maestro.start.timeZone ?? 'UTC';
  const ms = Date.parse(maestro.start.dateTime), dur = Date.parse(maestro.end.dateTime) - ms;
  const off = desfase(ms, tz) * 60_000;
  const local = ms + off, dia = Math.floor(local / 86_400_000) * 86_400_000, hora = local - dia;
  return fechasDeSerie(regla, dia).map((d) => {
    const s = d + hora - off;
    const t = { dateTime: conDesfase(s, tz), timeZone: tz };
    return {
      ...base, id: `${maestro.id}_${new Date(s).toISOString().replace(/[-:]/g, '').replace('.000', '')}`, recurringEventId: maestro.id,
      start: t, end: { dateTime: conDesfase(s + dur, tz), timeZone: tz }, originalStartTime: t,
    };
  });
}

export async function crearServidorEscrituras(o) {
  const srv = await crearServidorGoogleFalso(o);
  const info = new Map();
  for (const [cuenta, lista] of Object.entries(o.calendarios)) for (const c of lista) info.set(c.id, { cuenta, accessRole: c.accessRole ?? 'reader' });
  const series = new Map();
  const modoEscritura = { rechazar: null };
  const evento = (cal, id) => srv.eventos(cal).find((g) => g.id === id) ?? null;
  const escribible = (cal) => ['owner', 'writer'].includes(info.get(cal)?.accessRole);

  const insertar = (cal, body) => {
    const start = aRespuesta(body.start), end = aRespuesta(body.end);
    if (!start) return ERRORES.sinHora('start');
    if (!end) return ERRORES.sinHora('end');
    if (body.id !== undefined && (typeof body.id !== 'string' || !/^[0-9a-v]{5,1024}$/.test(body.id))) return ERRORES.idInvalido();
    if (body.id && (evento(cal, body.id) || series.has(body.id))) return ERRORES.duplicado();
    const id = body.id ?? idNuevo(), ahora = ahoraIso();
    const g = {
      kind: 'calendar#event', etag: etagNuevo(), id, status: 'confirmed', htmlLink: `https://www.google.com/calendar/event?eid=${id}`,
      created: ahora, updated: ahora, ...(typeof body.summary === 'string' ? { summary: body.summary } : {}),
      ...(body.description ? { description: body.description } : {}), ...(body.location ? { location: body.location } : {}),
      creator: { email: cal, self: true }, organizer: { email: cal, self: true }, start, end,
      ...(Array.isArray(body.recurrence) ? { recurrence: body.recurrence } : {}),
      ...(Array.isArray(body.attendees) ? { attendees: body.attendees.map((a) => ({ ...a, responseStatus: 'needsAction' })) } : {}),
      iCalUID: `${id}@google.com`, sequence: 0, reminders: { useDefault: true }, eventType: 'default',
    };
    if (g.recurrence) {
      series.set(id, { cal, g });
      for (const i of instancias(g)) srv.poner(cal, i);
    } else srv.poner(cal, g);
    return { estado: 200, cuerpo: g };
  };

  const parchar = (cal, id, body) => {
    const g = evento(cal, id);
    if (!g) return ERRORES[404]();
    if (g.status === 'cancelled') return { estado: 200, cuerpo: g };
    const n = { ...g };
    for (const [k, v] of Object.entries(body)) {
      if (k === 'start' || k === 'end') {
        const mezcla = Object.fromEntries(Object.entries({ ...g[k], ...v }).filter(([, x]) => x !== null));
        if (mezcla.date && mezcla.dateTime) return ERRORES.tipoMezclado(k);
        const t = aRespuesta(mezcla);
        if (!t) return ERRORES.sinHora(k);
        n[k] = t;
      } else if ((k === 'description' || k === 'location') && v === '') delete n[k];
      else n[k] = v;
    }
    if (JSON.stringify([n.start, n.end]) !== JSON.stringify([g.start, g.end])) n.sequence = (g.sequence ?? 0) + 1;
    n.updated = ahoraIso();
    n.etag = etagNuevo();
    srv.poner(cal, n);
    return { estado: 200, cuerpo: n };
  };

  const mover = (cal, id, destino) => {
    const d = info.get(destino);
    if (!destino || !d || d.cuenta !== info.get(cal).cuenta) return ERRORES[404]();
    if (!escribible(destino)) return ERRORES[403]();
    const g = evento(cal, id);
    if (!g || g.status === 'cancelled') return ERRORES[404]();
    if (g.recurringEventId) return ERRORES.instancia();
    srv.borrar(cal, id);
    const n = { ...g, organizer: { email: destino, self: true }, updated: ahoraIso(), etag: etagNuevo() };
    srv.poner(destino, n);
    return { estado: 200, cuerpo: n };
  };

  const borrar = (cal, id) => {
    const g = evento(cal, id);
    if (!g) {
      const s = series.get(id);
      if (!s || s.cal !== cal) return ERRORES[404]();
      for (const i of srv.eventos(cal)) if (i.recurringEventId === id && i.status !== 'cancelled') srv.borrar(cal, i.id);
      series.delete(id);
      return { estado: 204, cuerpo: '' };
    }
    if (g.status === 'cancelled') return ERRORES[410]();
    srv.borrar(cal, id);
    return { estado: 204, cuerpo: '' };
  };

  srv.modo.rechazar = (p) => {
    const uno = p.metodo === 'GET' && p.cuenta ? /^\/calendar\/v3\/calendars\/([^/]+)\/events\/([^/]+)$/.exec(p.ruta) : null;
    if (uno) {
      const cal = decodeURIComponent(uno[1]);
      if (info.get(cal)?.cuenta !== p.cuenta) return ERRORES[404]();
      const g = evento(cal, decodeURIComponent(uno[2])) ?? series.get(decodeURIComponent(uno[2]))?.g;
      return g ? { estado: 200, cuerpo: g } : ERRORES[404]();
    }
    if (p.metodo === 'GET' || !p.ruta.startsWith('/calendar/v3/')) return null;
    if (!p.cuenta) return ERRORES[401]();
    const forzado = modoEscritura.rechazar?.(p);
    if (forzado) return forzado;
    const api = p.ruta.slice('/calendar/v3/'.length);
    const m = /^calendars\/([^/]+)\/events(?:\/([^/]+)(\/move)?)?$/.exec(api);
    if (!m) return null;
    const cal = decodeURIComponent(m[1]);
    const id = m[2] !== undefined ? decodeURIComponent(m[2]) : null;
    const operacion = p.metodo === 'POST' && id === null ? 'insertar' : p.metodo === 'PATCH' && id && !m[3] ? 'parchar'
      : p.metodo === 'POST' && id && m[3] ? 'mover' : p.metodo === 'DELETE' && id && !m[3] ? 'borrar' : null;
    if (!operacion) return null;
    if (info.get(cal)?.cuenta !== p.cuenta) return ERRORES[404]();
    if (!escribible(cal)) return ERRORES[403]();
    let body = {};
    if (operacion === 'insertar' || operacion === 'parchar') {
      try { body = JSON.parse(p.cuerpo); } catch { return ERRORES.json(); }
      if (!body || typeof body !== 'object' || Array.isArray(body)) return ERRORES.json();
    }
    if (operacion === 'insertar') return insertar(cal, body);
    if (operacion === 'parchar') return parchar(cal, id, body);
    if (operacion === 'mover') return mover(cal, id, p.consulta.destination);
    return borrar(cal, id);
  };

  return {
    ...srv,
    modoEscritura,
    series,
    evento,
    escrituras: () => srv.peticiones.filter((p) => p.metodo !== 'GET' && p.ruta !== '/token'),
  };
}

export function crearServidorEscriturasDeCache(state, cuentas, extra = {}) {
  return crearServidorEscrituras({ cuentas, calendarios: calendariosDeCache(state), eventos: geventosDeCache(state), ...extra });
}
