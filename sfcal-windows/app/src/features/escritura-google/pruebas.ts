/// <reference types="node" />
import type { App } from "../app";
import { appDePrueba, almacenMemoria, cacheDelFixture, type AlmacenMemoria } from "../app/pruebas";
import { aCache } from "../modelo";
import { activarSyncGoogle, type SyncGoogle } from "../sync-google";
import { LLAVES_FIXTURE, transporteDePrueba } from "../sync-google/pruebas";
import { activarEscrituraGoogle } from "./index";
import { crearServidorEscriturasDeCache, type ServidorEscrituras } from "./servidor-escrituras-falso.mjs";

export interface EntornoEscrituras {
  app: App;
  almacen: AlmacenMemoria;
  srv: ServidorEscrituras;
  sync: SyncGoogle;
  syncsPedidos: () => number;
  cerrar(): Promise<void>;
}

export async function entornoEscrituras(): Promise<EntornoEscrituras> {
  const json = aCache(cacheDelFixture());
  const almacen = almacenMemoria();
  const app = await appDePrueba(almacen);
  const srv = await crearServidorEscriturasDeCache(json, LLAVES_FIXTURE);
  const t = transporteDePrueba(srv.base, LLAVES_FIXTURE);
  const sync = activarSyncGoogle(app, { transporte: t.transporte });
  let pedidos = 0;
  const original = sync.pedirSync.bind(sync);
  sync.pedirSync = () => { pedidos++; return original(); };
  activarEscrituraGoogle(app);
  return { app, almacen, srv, sync, syncsPedidos: () => pedidos, cerrar: () => srv.cerrar() };
}
