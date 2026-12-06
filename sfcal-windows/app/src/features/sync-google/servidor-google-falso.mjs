import { createServer } from 'node:http';

const json = (res, estado, cuerpo) => {
  const texto = typeof cuerpo === 'string' ? cuerpo : JSON.stringify(cuerpo);
  res.writeHead(estado, { 'Content-Type': 'application/json; charset=utf-8', 'Content-Length': Buffer.byteLength(texto) });
  res.end(texto);
};

function instante(t) {
  if (!t) return null;
  if (t.dateTime) return Date.parse(t.dateTime);
  if (t.date) return Date.parse(`${t.date}T00:00:00-05:00`);
  return null;
}

export function geventosDeCache(state) {
  const REF = Date.UTC(2001, 0, 1);
  const iso = (s) => new Date(REF + s * 1000).toISOString().replace('.000Z', 'Z');
  const dia = (s) => new Date(REF + s * 1000 - 5 * 3600_000).toISOString().slice(0, 10);
  const out = {};
  for (const [cal, lista] of Object.entries(state.events)) {
    out[cal] = lista.filter((e) => !e.pending).map((e) => ({
      id: e.id, status: e.status, summary: e.summary,
      start: e.isAllDay ? { date: dia(e.start) } : { dateTime: iso(e.start) },
      end: e.isAllDay ? { date: dia(e.end) } : { dateTime: iso(e.end) },
      ...(e.recurringEventId ? { recurringEventId: e.recurringEventId } : {}),
      ...(e.etag ? { etag: e.etag } : {}),
      ...(e.notes ? { description: e.notes } : {}),
      ...(e.location ? { location: e.location } : {}),
    }));
  }
  return out;
}

export function calendariosDeCache(state) {
  const out = {};
  for (const c of state.calendars) {
    (out[c.accountId] ??= []).push({
      kind: 'calendar#calendarListEntry', id: c.id, summary: c.isPrimary ? c.id : c.summary,
      backgroundColor: c.bgColorHex, foregroundColor: c.fgColorHex, accessRole: c.accessRole, ...(c.isPrimary ? { primary: true } : {}),
    });
  }
  return out;
}

export async function crearServidorGoogleFalso({ cuentas, calendarios, eventos = {}, expiresIn = 3600 }) {
  let version = 0;
  const datos = new Map();
  const duenoDe = new Map();
  for (const [cuenta, lista] of Object.entries(calendarios)) for (const c of lista) duenoDe.set(c.id, cuenta);
  for (const cal of duenoDe.keys()) datos.set(cal, new Map());
  for (const [cal, lista] of Object.entries(eventos)) {
    const m = datos.get(cal) ?? new Map();
    datos.set(cal, m);
    for (const g of lista) m.set(g.id, { g: { kind: 'calendar#event', ...g }, v: ++version });
  }
  const emitidosSync = new Set();
  const accesos = new Map();
  const emitidos = { access: [] };
  const peticiones = [];
  const modo = { tamPagina: Infinity, expiresIn, rechazar: null, retener: null };
  let n = 0;

  const tokenSync = (cal) => { const t = `st:${cal}:${version}`; emitidosSync.add(t); return t; };

  const srv = createServer((req, res) => {
    let cuerpo = '';
    req.on('data', (d) => { cuerpo += d; });
    req.on('end', async () => {
      const u = new URL(req.url, 'http://127.0.0.1');
      const ruta = u.pathname;
      const consulta = Object.fromEntries(u.searchParams);
      const autorizacion = req.headers.authorization ?? null;
      const acc = autorizacion?.startsWith('Bearer ') ? accesos.get(autorizacion.slice(7)) : undefined;
      const p = { metodo: req.method, ruta, query: u.search.slice(1), consulta, autorizacion, contentType: req.headers['content-type'] ?? null, cuerpo,
        cuenta: acc?.cuenta ?? null, instante: Date.now() };
      peticiones.push(p);
      if (modo.retener) await modo.retener(p);
      const forzado = modo.rechazar?.(p);
      if (forzado) return json(res, forzado.estado, forzado.cuerpo);

      if (req.method === 'POST' && ruta === '/token') {
        const f = Object.fromEntries(new URLSearchParams(cuerpo));
        const cuenta = Object.entries(cuentas).find(([, c]) => c.client_id === f.client_id)?.[0];
        const c = cuenta ? cuentas[cuenta] : null;
        if (f.grant_type !== 'refresh_token' || !c || c.client_secret !== f.client_secret || c.refresh_token !== f.refresh_token) {
          return json(res, 400, { error: 'invalid_grant', error_description: 'Bad Request' });
        }
        const access = `ya29.falso-${cuenta}-${++n}`;
        emitidos.access.push(access);
        accesos.set(access, { cuenta, vence: Date.now() + modo.expiresIn * 1000 });
        return json(res, 200, { access_token: access, expires_in: modo.expiresIn, scope: 'https://www.googleapis.com/auth/calendar', token_type: 'Bearer' });
      }
      if (!ruta.startsWith('/calendar/v3/')) return json(res, 404, { error: { code: 404, message: 'Not Found' } });
      if (!acc || acc.vence <= Date.now()) {
        return json(res, 401, { error: { code: 401, message: 'Request had invalid authentication credentials.', status: 'UNAUTHENTICATED' } });
      }
      const api = ruta.slice('/calendar/v3/'.length);
      if (req.method === 'GET' && api === 'users/me/calendarList') {
        return json(res, 200, { kind: 'calendar#calendarList', items: calendarios[acc.cuenta] ?? [] });
      }
      const m = /^calendars\/([^/]+)\/events$/.exec(api);
      if (req.method === 'GET' && m) {
        const cal = decodeURIComponent(m[1]);
        if (duenoDe.get(cal) !== acc.cuenta) return json(res, 404, { error: { code: 404, message: 'Not Found' } });
        let lista = [...(datos.get(cal) ?? new Map()).values()];
        if (consulta.syncToken !== undefined) {
          if (!emitidosSync.has(consulta.syncToken) || !consulta.syncToken.startsWith(`st:${cal}:`)) {
            return json(res, 410, { error: { code: 410, message: 'Sync token is no longer valid, a full sync is required.', errors: [{ reason: 'fullSyncRequired' }] } });
          }
          const desde = Number(consulta.syncToken.slice(`st:${cal}:`.length));
          lista = lista.filter((x) => x.v > desde);
        } else {
          const ini = Date.parse(consulta.timeMin), fin = Date.parse(consulta.timeMax);
          lista = lista.filter((x) => { const s = instante(x.g.start), e = instante(x.g.end) ?? s; return s === null || (s < fin && e > ini); });
        }
        lista.sort((a, b) => a.v - b.v);
        const desdeIdx = consulta.pageToken ? Number(consulta.pageToken.slice(2)) : 0;
        const tam = Math.min(Number(consulta.maxResults ?? 250), modo.tamPagina);
        const pagina = lista.slice(desdeIdx, desdeIdx + tam);
        const resto = desdeIdx + tam < lista.length;
        return json(res, 200, {
          kind: 'calendar#events', items: pagina.map((x) => x.g),
          ...(resto ? { nextPageToken: `p:${desdeIdx + tam}` } : { nextSyncToken: tokenSync(cal) }),
        });
      }
      return json(res, 404, { error: { code: 404, message: 'Not Found' } });
    });
  });
  await new Promise((ok) => srv.listen(0, '127.0.0.1', ok));
  const puerto = srv.address().port;
  const tocar = (cal, g) => {
    const m = datos.get(cal);
    if (!m) throw new Error(`calendario desconocido ${cal}`);
    m.set(g.id, { g: { kind: 'calendar#event', ...g }, v: ++version });
  };
  return {
    puerto,
    base: `http://127.0.0.1:${puerto}/`,
    peticiones,
    emitidos,
    modo,
    poner: (cal, g) => tocar(cal, g),
    cambiar: (cal, id, cambios) => tocar(cal, { ...datos.get(cal).get(id).g, ...cambios }),
    borrar: (cal, id) => tocar(cal, { id, status: 'cancelled' }),
    invalidarSync: (cal) => { for (const t of [...emitidosSync]) if (t.startsWith(`st:${cal}:`)) emitidosSync.delete(t); },
    vencerAccesos: () => { for (const a of accesos.values()) a.vence = 0; },
    eventos: (cal) => [...(datos.get(cal)?.values() ?? [])].map((x) => x.g),
    secretos: () => [...new Set([...Object.values(cuentas).flatMap((c) => [c.client_secret, c.refresh_token]), ...emitidos.access])],
    cerrar: () => new Promise((ok) => { srv.closeAllConnections?.(); srv.close(() => ok()); }),
  };
}
