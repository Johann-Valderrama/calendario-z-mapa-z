import { ahora, nuevoTaskDraft, type App } from "../app";
import { syncGoogleDe } from "../sync-google";
import { todoistDe } from "../todoist";
import {
  buscarConfirmado, ESPERA_ROUNDTRIP_MS, rfc3339Utc, salidaSyncOnce, tamanoSnapshot, TITULO_ROUNDTRIP, vistaDeSnapshot, type ModoCli,
} from "./logica";
import { capturar, terminar } from "./puente";

const dormir = (ms: number) => new Promise<void>((ok) => setTimeout(ok, ms));
const texto = (e: unknown) => (e instanceof Error ? e.message : String(e));

async function syncUnaVez(app: App): Promise<void> {
  const sg = syncGoogleDe(app);
  if (sg) {
    await sg.refreshCalendars();
    await sg.syncAll();
  }
  await todoistDe(app)?.syncTodoist();
}

async function syncOnce(app: App): Promise<void> {
  await syncUnaVez(app);
  const { lineas, codigo } = salidaSyncOnce(app.tienda.calendars, app.tienda.eventsByCalendar, app.tienda.health);
  await terminar(lineas, codigo);
}

async function snapshot(app: App, cli: Extract<ModoCli, { modo: "snapshot" }>, montar: () => void): Promise<void> {
  await syncUnaVez(app);
  void app.preferencias.cambiar({ dark: !cli.light });
  app.estado.zoomReset();
  const { modo, composerTarea } = vistaDeSnapshot(cli.vista);
  app.estado.setMode(modo);
  if (composerTarea) app.estado.poner({ taskDraft: nuevoTaskDraft() });
  montar();
  await dormir(1500);
  const { ancho, alto } = tamanoSnapshot(cli.vista);
  await capturar(cli.salida, ancho, alto);
}

async function roundtrip(app: App, cli: Extract<ModoCli, { modo: "roundtrip" }>): Promise<void> {
  await syncUnaVez(app);
  if (!app.tienda.calendar(cli.calendario)) return terminar([`RT_FAIL calendario ${cli.calendario} no existe`], 1);
  const inicio = new Date(ahora().getTime() + 3 * 3600_000);
  void app.escrituras.crearEvento({
    calendarId: cli.calendario, title: TITULO_ROUNDTRIP, start: inicio, end: new Date(inicio.getTime() + 3600_000), isAllDay: false,
  });
  await dormir(ESPERA_ROUNDTRIP_MS);
  const creado = buscarConfirmado(app.tienda.eventsByCalendar, TITULO_ROUNDTRIP);
  if (!creado) return terminar(["RT_FAIL el evento no confirmó contra Google"], 1);
  const lineas = [`RT_CREATED id=${creado.id} start=${rfc3339Utc(creado.start)}`];
  void app.escrituras.moverEvento(creado, new Date(creado.start.getTime() + 5400_000), new Date(creado.end.getTime() + 5400_000));
  await dormir(ESPERA_ROUNDTRIP_MS);
  const movido = app.tienda.event(creado.id);
  if (!movido || movido.pending) return terminar([...lineas, "RT_FAIL el move no confirmó"], 1);
  await terminar([...lineas, `RT_MOVED id=${movido.id} start=${rfc3339Utc(movido.start)} (+90 min)`, "RT_OK"], 0);
}

export async function ejecutarModoCli(app: App, cli: ModoCli, montar: () => void): Promise<void> {
  try {
    if (cli.modo === "sync-once") await syncOnce(app);
    else if (cli.modo === "snapshot") await snapshot(app, cli, montar);
    else if (cli.modo === "roundtrip") await roundtrip(app, cli);
  } catch (e) {
    const falla = cli.modo === "snapshot" ? ["SNAPSHOT_FAIL"] : cli.modo === "roundtrip" ? [`RT_FAIL ${texto(e)}`] : [`errors: ${texto(e)}`];
    await terminar(falla, 1).catch(() => undefined);
  }
}
