import { crearProveedorOptimista, type App } from "../app";
import { syncGoogleDe } from "../sync-google";
import { crearRemotoGoogle } from "./remoto";

export { conTipoLimpio, cuerpoFechas, cuerpoInsertar, cuerpoParchar, type CuerpoFechas } from "./cuerpos";
export { crearRemotoGoogle, type OpcionesRemotoGoogle } from "./remoto";

export function activarEscrituraGoogle(app: App): () => void {
  const remoto = crearRemotoGoogle({ cliente: (cuenta) => syncGoogleDe(app)?.clienteDe(cuenta) ?? null, fechas: app.fechas });
  return app.ponerEscrituras(
    crearProveedorOptimista(app.tienda, remoto, {
      recordarCalendario: (id) => void app.preferencias.cambiar({ defaultCalendar: id }),
      pedirSync: () => void syncGoogleDe(app)?.pedirSync(),
    }),
  );
}
