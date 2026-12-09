#!/usr/bin/env node
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

const args = process.argv.slice(2);
const salida = args.find((a, i) => !a.startsWith('--') && args[i - 1] !== '--semilla');
if (!salida) { console.error('uso: node generar-fixture.mjs <carpeta-salida> [--semilla N] [--taller]'); process.exit(2); }
const taller = args.includes('--taller');
const iSem = args.indexOf('--semilla');
const semilla = iSem >= 0 ? Number(args[iSem + 1]) : 42;
if (!Number.isInteger(semilla)) { console.error('--semilla debe ser entero'); process.exit(2); }

function mulberry32(a) {
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
const rnd = mulberry32(semilla);
const pick = (xs) => xs[Math.floor(rnd() * xs.length)];

export const AHORA = '2026-12-09T10:30:00-05:00';
const OFFSET_H = -5;
const REF_2001 = Date.UTC(2001, 0, 1) / 1000;

function t(y, mo, d, h = 0, mi = 0) {
  return Date.UTC(y, mo - 1, d, h - OFFSET_H, mi) / 1000 - REF_2001;
}

const CAL = {
  personal: 'personal@ejemplo.test',
  gimnasio: 'gimnasio-ficticio@group.calendar.google.com',
  objetivo: 'objetivo-semana-ficticio@group.calendar.google.com',
  trabajo: 'trabajo@ejemplo.test',
  festivos: 'es.co#holiday@group.v.calendar.google.com',
};
const calendars = [
  { id: CAL.personal, accountId: 'personal', summary: 'Personal', bgColorHex: '#7986cb', fgColorHex: '#000000', accessRole: 'owner', isPrimary: true },
  { id: CAL.gimnasio, accountId: 'personal', summary: 'Gimnasio', bgColorHex: '#33b679', fgColorHex: '#000000', accessRole: 'owner', isPrimary: false },
  { id: CAL.objetivo, accountId: 'personal', summary: 'Objetivo de la semana', bgColorHex: '#f6bf26', fgColorHex: '#000000', accessRole: 'owner', isPrimary: false },
  { id: CAL.trabajo, accountId: 'trabajo', summary: 'Trabajo', bgColorHex: '#d50000', fgColorHex: '#ffffff', accessRole: 'owner', isPrimary: true },
  { id: CAL.festivos, accountId: 'trabajo', summary: 'Festivos en Colombia', bgColorHex: '#9e69af', fgColorHex: '#000000', accessRole: 'reader', isPrimary: false },
];
const cuentaDe = Object.fromEntries(calendars.map((c) => [c.id, c.accountId]));

const events = Object.fromEntries(calendars.map((c) => [c.id, []]));
let n = 0;
function ev(cal, summary, start, end, extra = {}) {
  n += 1;
  const e = {
    id: extra.id ?? `ev${String(n).padStart(3, '0')}`,
    calendarId: cal, accountId: cuentaDe[cal], summary, start, end,
    isAllDay: extra.isAllDay ?? false, status: 'confirmed', pending: extra.pending ?? false,
  };
  for (const k of ['recurringEventId', 'etag', 'notes', 'location']) if (extra[k] !== undefined) e[k] = extra[k];
  if (extra.updated !== undefined) e.updated = extra.updated;
  events[cal].push(e);
}
const dia = (y, mo, d, extra = {}) => [t(y, mo, d), t(y, mo, d + 1), { isAllDay: true, ...extra }];

ev(CAL.trabajo, 'Standup', t(2026, 12, 7, 8, 0), t(2026, 12, 7, 8, 30), { recurringEventId: 'standup-rec', etag: '"e1"' });
ev(CAL.trabajo, 'Standup', t(2026, 12, 9, 8, 0), t(2026, 12, 9, 8, 30), { recurringEventId: 'standup-rec' });
ev(CAL.personal, 'Cumpleaños de Ana', ...dia(2026, 12, 7));
ev(CAL.festivos, 'Día de la Inmaculada Concepción', ...dia(2026, 12, 8));
ev(CAL.trabajo, 'Día sin reuniones', ...dia(2026, 12, 11));
ev(CAL.personal, 'Conferencia AgentConf', t(2026, 12, 10), t(2026, 12, 13), { isAllDay: true, location: 'Medellín' });
ev(CAL.objetivo, 'Preparar el taller de productividad', t(2026, 12, 7), t(2026, 12, 14), { isAllDay: true });
ev(CAL.trabajo, 'Revisión de sprint', t(2026, 12, 9, 14, 0), t(2026, 12, 9, 15, 0), { notes: 'Demo del tablero' });
ev(CAL.personal, 'Llamada con el banco', t(2026, 12, 9, 14, 30), t(2026, 12, 9, 15, 30));
ev(CAL.trabajo, 'Taller de diseño', t(2026, 12, 10, 9, 0), t(2026, 12, 10, 10, 30), { location: 'Sala 3' });
ev(CAL.personal, 'Dentista', t(2026, 12, 10, 9, 30), t(2026, 12, 10, 10, 0));
ev(CAL.gimnasio, 'Clase de spinning', t(2026, 12, 10, 10, 0), t(2026, 12, 10, 11, 0));
ev(CAL.personal, 'Viaje nocturno a Cali', t(2026, 12, 11, 22, 0), t(2026, 12, 12, 1, 30));
ev(CAL.trabajo, 'Propuesta en vuelo', t(2026, 12, 9, 16, 0), t(2026, 12, 9, 17, 0), { id: 'tmp-ejemplo-pendiente', pending: true });
ev(CAL.trabajo, '1:1 con Laura', t(2026, 12, 9, 11, 0), t(2026, 12, 9, 11, 45));
ev(CAL.trabajo, 'Bloque de foco', t(2026, 12, 9, 11, 45), t(2026, 12, 9, 13, 0));
ev(CAL.gimnasio, 'Pesas', t(2026, 12, 8, 6, 0), t(2026, 12, 8, 7, 0));
ev(CAL.personal, 'Madrugada', t(2026, 12, 12, 4, 0), t(2026, 12, 12, 5, 30));
ev(CAL.objetivo, 'Lanzar beta', t(2026, 12, 1), t(2027, 1, 1), { isAllDay: true });

const titulos = ['Almuerzo con Pedro', 'Revisión de métricas', 'Pago de servicios', 'Entrevista', 'Yoga', 'Planeación', 'Mercado', 'Clase de inglés', 'Reunión de equipo', 'Café con Marta'];
const calsRelleno = [CAL.personal, CAL.gimnasio, CAL.trabajo];
const diasRelleno = [[2026, 11, 30], [2026, 12, 2], [2026, 12, 3], [2026, 12, 4], [2026, 12, 7], [2026, 12, 8], [2026, 12, 9], [2026, 12, 11],
  [2026, 12, 12], [2026, 12, 13], [2026, 12, 14], [2026, 12, 15], [2026, 12, 16], [2026, 12, 18], [2026, 12, 21], [2026, 12, 23],
  [2026, 12, 28], [2027, 1, 4], [2026, 11, 25], [2026, 12, 17], [2026, 12, 22]];
for (const [y, mo, d] of diasRelleno) {
  const h = 7 + Math.floor(rnd() * 12);
  const mi = pick([0, 15, 30, 45]);
  const dur = pick([30, 45, 60, 90]);
  const ini = t(y, mo, d, h, mi);
  ev(pick(calsRelleno), pick(titulos), ini, ini + dur * 60);
}
if (taller) {
  events[CAL.personal] = events[CAL.personal].filter((e) => e.summary !== 'Dentista');
  for (const e of events[CAL.trabajo]) if (e.pending) Object.assign(e, { id: 'ev-propuesta', pending: false });
}
for (const c of Object.keys(events)) events[c].sort((a, b) => (a.start - b.start) || (a.id < b.id ? -1 : 1));

const state = {
  calendars,
  events,
  syncTokens: { [CAL.personal]: 'FAKE-synctoken-personal', [CAL.trabajo]: 'FAKE-synctoken-trabajo' },
  hiddenCalendarIds: [],
  savedAt: t(2026, 12, 9, 10, 25),
};

const tarea = (id, content, o = {}) => ({
  id, content, description: o.description ?? '', labels: o.labels ?? [], project_id: o.project ?? 'p-inbox',
  section_id: o.section ?? null, due: o.due ? { date: o.due } : null, priority: o.priority ?? 1,
  duration: o.dur ? { amount: o.dur[0], unit: o.dur[1] } : null,
});
const todoist = {
  projects: [{ id: 'p-inbox', name: 'Inbox' }, { id: 'p-casa', name: 'Casa' }, { id: 'p-trabajo', name: 'Trabajo' }],
  labels: [{ name: 'rapido' }, { name: 'llamada' }, { name: 'compras' }],
  sections: [
    { id: 's-casa-porhacer', name: '📋 Por hacer', project_id: 'p-casa' },
    { id: 's-casa-haciendo', name: '🔥 Haciendo', project_id: 'p-casa' },
    { id: 's-trab-porhacer', name: 'Por hacer', project_id: 'p-trabajo' },
    { id: 's-trab-ideas', name: '💡 Ideas', project_id: 'p-trabajo' },
  ],
  tasks: [
    tarea('t01', 'Escribir el informe', { project: 'p-casa', section: 's-casa-haciendo', due: '2026-12-09T09:00:00', priority: 4, dur: [90, 'minute'] }),
    tarea('t02', 'Llamar al contador', { labels: ['llamada'], due: '2026-12-09T11:00:00', priority: 3, dur: [30, 'minute'] }),
    tarea('t03', 'Comprar regalo de Ana', { project: 'p-casa', section: 's-casa-porhacer', labels: ['compras'], due: '2026-12-09', priority: 2 }),
    tarea('t04', 'Pagar factura de luz', { project: 'p-casa', due: '2026-12-07', priority: 4 }),
    tarea('t05', 'Preparar demo', { project: 'p-trabajo', section: 's-trab-porhacer', due: '2026-12-10T15:00:00Z', priority: 3 }),
    tarea('t06', 'Revisar contrato', { project: 'p-trabajo', section: 's-trab-porhacer', due: '2026-12-11T08:00:00.000' }),
    tarea('t07', 'Mudanza de oficina', { project: 'p-trabajo', due: '2026-12-12', dur: [1, 'day'] }),
    tarea('t08', 'Idea: modo enfoque', { project: 'p-trabajo', section: 's-trab-ideas' }),
    tarea('t09', 'Ordenar el garaje', { project: 'p-casa', priority: 2 }),
    tarea('t10', 'Leer el informe anual', { description: 'Capítulos 1 a 3', labels: ['rapido'] }),
    tarea('t11', 'Comprar regalos de Navidad', { project: 'p-casa', section: 's-casa-porhacer', labels: ['compras'], due: '2026-12-20', priority: 3 }),
    tarea('t12', 'Renovar pasaporte', { due: '2027-01-05' }),
    tarea('t13', 'Enviar reporte semanal', { project: 'p-trabajo', section: 's-trab-porhacer', due: '2026-12-11T17:00:00', priority: 2, dur: [45, 'minute'] }),
    tarea('t14', 'Regar las plantas', { project: 'p-casa', due: '2026-12-08T07:30:00' }),
    tarea('t15', 'Llamar a mamá', { labels: ['llamada'], due: '2026-12-13T12:00:00', priority: 1 }),
  ],
  doneToday: [
    tarea('d01', 'Responder correos', { project: 'p-trabajo', due: '2026-12-09T08:30:00' }),
    tarea('d02', 'Sacar la basura', { project: 'p-casa' }),
  ],
};

const token = (cuenta) => JSON.stringify({
  client_id: `FAKE-client-id-${cuenta}.apps.ejemplo.test`,
  client_secret: 'FAKE-client-secret-no-es-real',
  refresh_token: `FAKE-refresh-token-${cuenta}-no-es-real`,
  token_uri: 'http://127.0.0.1:9/token',
  account: `${cuenta}@ejemplo.test`,
}, null, 2) + '\n';

mkdirSync(join(salida, 'cache'), { recursive: true });
writeFileSync(join(salida, 'cache', 'state.json'), JSON.stringify(state));
writeFileSync(join(salida, 'token-personal.json'), token('personal'));
writeFileSync(join(salida, 'token-trabajo.json'), token('trabajo'));
writeFileSync(join(salida, 'todoist.token'), 'FAKE-todoist-token-no-es-real\n');
writeFileSync(join(salida, 'todoist-fixture.json'), JSON.stringify(todoist, null, 2) + '\n');
const total = Object.values(events).reduce((s, l) => s + l.length, 0);
console.log(`FIXTURE_OK ${salida} semilla=${semilla} calendarios=${calendars.length} eventos=${total} tareas=${todoist.tasks.length} hechasHoy=${todoist.doneToday.length}`);
