/// <reference types="node" />
import { PREFERENCIAS_POR_DEFECTO, type App } from "../app";
import { appDePrueba, almacenMemoria, cacheDelFixture, type AlmacenMemoria } from "../app/pruebas";
import { aCache, type Preferencias } from "../modelo";
import { activarSyncGoogle, type SyncGoogle } from "../sync-google";
import { LLAVES_FIXTURE, transporteDePrueba } from "../sync-google/pruebas";
import { activarTodoist, type EstadoTodoist } from "../todoist";
import { crearServidorFalso, fixtureDeEjemplo, transporteHacia, type ServidorFalso } from "../todoist/pruebas";
import { activarEspejo } from "./index";
import { crearServidorEspejoDeCache, type ServidorEspejo } from "./servidor-espejo-falso.mjs";

export interface EntornoEspejo {
  app: App;
  almacen: AlmacenMemoria;
  google: ServidorEspejo;
  todoist: ServidorFalso;
  sync: SyncGoogle;
  td: EstadoTodoist;
  cerrar(): Promise<void>;
}

export interface OpcionesEntorno {
  sinTodoist?: boolean;
  cuentas?: { id: string; email: string }[];
  espejoExiste?: boolean;
  mirrorCalendar?: string;
}

export async function entornoEspejo(o: OpcionesEntorno = {}): Promise<EntornoEspejo> {
  const json = aCache(cacheDelFixture());
  const prefs: Preferencias = { ...PREFERENCIAS_POR_DEFECTO, taskDurations: {}, mirrorCalendar: o.mirrorCalendar ?? null };
  const almacen = almacenMemoria({ prefs });
  if (o.sinTodoist) almacen.todoistDisponible = async () => false;
  if (o.cuentas) {
    const cuentas = o.cuentas;
    almacen.listarCuentas = async () => cuentas;
  }
  const app = await appDePrueba(almacen);
  const google = await crearServidorEspejoDeCache(json, LLAVES_FIXTURE, { espejo: { existe: !!o.espejoExiste } });
  const { todoist: fixture, token } = fixtureDeEjemplo();
  const todoist = await crearServidorFalso({ fixture, token });
  const sync = activarSyncGoogle(app, { transporte: transporteDePrueba(google.base, LLAVES_FIXTURE).transporte });
  const td = activarTodoist(app, { transporte: transporteHacia(todoist.base, token) });
  activarEspejo(app);
  return {
    app, almacen, google, todoist, sync, td,
    cerrar: async () => { await google.cerrar(); await todoist.cerrar(); },
  };
}
