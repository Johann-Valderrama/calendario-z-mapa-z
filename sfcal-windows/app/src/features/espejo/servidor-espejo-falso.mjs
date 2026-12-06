import { calendariosDeCache, crearServidorEscrituras, geventosDeCache } from '../escritura-google/servidor-escrituras-falso.mjs';

export const ID_ESPEJO = 'tareas-todoist-falso@group.calendar.google.com';
const etag = () => `"${Date.now()}${Math.floor(Math.random() * 1000)}"`;
const noImplementado = (message) => ({ estado: 501, cuerpo: { error: { code: 501, message: `servidor falso: ${message}` } } });

export async function crearServidorEspejo({ espejo: oe = {}, ...o }) {
  const cuenta = oe.cuenta ?? 'personal';
  const id = oe.id ?? ID_ESPEJO;
  const entrada = { kind: 'calendar#calendarListEntry', id, summary: oe.summary ?? 'Tareas · Todoist', accessRole: 'owner', backgroundColor: '#9fe1e7', foregroundColor: '#000000' };
  const calendarios = { ...o.calendarios, [cuenta]: [...(o.calendarios[cuenta] ?? []), entrada] };
  const srv = await crearServidorEscrituras({ ...o, calendarios });
  const lista = calendarios[cuenta];
  const estado = { id, cuenta, creado: !!oe.existe, creaciones: 0, colorId: null };
  if (!oe.existe) lista.splice(lista.indexOf(entrada), 1);

  const interno = srv.modo.rechazar;
  srv.modo.rechazar = (p) => {
    if (p.metodo === 'GET' || !p.ruta.startsWith('/calendar/v3/')) return interno(p);
    const api = p.ruta.slice('/calendar/v3/'.length);
    const esCrear = p.metodo === 'POST' && api === 'calendars';
    const color = p.metodo === 'PATCH' ? /^users\/me\/calendarList\/([^/]+)$/.exec(api) : null;
    if (esCrear || color) {
      if (!p.cuenta) return interno(p);
      const forzado = srv.modoEscritura.rechazar?.(p);
      if (forzado) return forzado;
      let body;
      try { body = JSON.parse(p.cuerpo); } catch { return { estado: 400, cuerpo: { error: { code: 400, message: 'Parse Error' } } }; }
      if (esCrear) {
        if (p.cuenta !== cuenta) return noImplementado(`solo crea el calendario espejo en la cuenta ${cuenta}`);
        if (estado.creado) return noImplementado('el calendario espejo ya existe (este servidor crea uno solo)');
        estado.creado = true;
        estado.creaciones++;
        entrada.summary = body.summary;
        lista.push(entrada);
        return { estado: 200, cuerpo: { kind: 'calendar#calendar', etag: etag(), id, summary: body.summary, timeZone: 'UTC' } };
      }
      const cal = decodeURIComponent(color[1]);
      const e = (calendarios[p.cuenta] ?? []).find((x) => x.id === cal);
      if (!e) return { estado: 404, cuerpo: { error: { code: 404, message: 'Not Found' } } };
      Object.assign(e, body);
      if (cal === id) estado.colorId = body.colorId ?? null;
      return { estado: 200, cuerpo: e };
    }
    const r = interno(p);
    const m = /^calendars\/([^/]+)\/events$/.exec(api);
    if (m && p.metodo === 'POST' && r?.estado === 200) {
      const body = JSON.parse(p.cuerpo);
      if (body.extendedProperties) {
        const g = { ...r.cuerpo, extendedProperties: body.extendedProperties };
        srv.poner(decodeURIComponent(m[1]), g);
        return { estado: 200, cuerpo: g };
      }
    }
    return r;
  };

  return {
    ...srv,
    espejo: estado,
    eventosEspejo: () => srv.eventos(id).filter((g) => g.status !== 'cancelled'),
  };
}

export function crearServidorEspejoDeCache(state, cuentas, extra = {}) {
  return crearServidorEspejo({ cuentas, calendarios: calendariosDeCache(state), eventos: geventosDeCache(state), ...extra });
}
