/// <reference types="node" />
import { appDePrueba, almacenMemoria } from "../app/pruebas";
import type { App } from "../app";
import type { Transporte } from "./cliente";
import { crearClienteTodoist } from "./cliente";
import { EstadoTodoist } from "./estado";
import { crearServidorFalso, fixtureDeEjemplo, type ServidorFalso } from "./servidor-falso.mjs";

export { crearServidorFalso, fixtureDeEjemplo };
export type { ServidorFalso };

export function transporteHacia(base: string, token: string): Transporte {
  return async (p) => {
    const r = await fetch(base + p.ruta, {
      method: p.metodo,
      headers: {
        Authorization: `Bearer ${token}`,
        ...(p.cuerpo === undefined ? {} : { "Content-Type": "application/json" }),
      },
      body: p.cuerpo === undefined ? undefined : JSON.stringify(p.cuerpo),
    });
    return { estado: r.status, cuerpo: await r.text() };
  };
}

export interface Entorno {
  app: App;
  srv: ServidorFalso;
  estado: EstadoTodoist;
  token: string;
  cuantas(metodo: string, ruta: string): number;
}

export async function entornoTodoist(o: { disponible?: boolean } = {}): Promise<Entorno> {
  const { todoist, token } = fixtureDeEjemplo();
  const srv = await crearServidorFalso({ fixture: todoist, token });
  const almacen = almacenMemoria();
  if (o.disponible === false) almacen.todoistDisponible = async () => false;
  const app = await appDePrueba(almacen);
  const cliente = app.tienda.todoistAvailable ? crearClienteTodoist(transporteHacia(srv.base, token), app.fechas) : null;
  const estado = new EstadoTodoist(app, cliente);
  return {
    app, srv, estado, token,
    cuantas: (metodo, ruta) => srv.peticiones.filter((p) => p.metodo === metodo && p.ruta === ruta).length,
  };
}
