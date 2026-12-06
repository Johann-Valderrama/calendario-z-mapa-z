import * as modelo from "../modelo";
import "./esqueleto.css";
import { instalarTeclado, RegistroAtajos } from "./atajos";
import { crearProveedorOptimista, crearRemotoLocal, type ProveedorEscrituras } from "./escrituras";
import { EstadoApp } from "./estado";
import type { DateKit } from "../fechas";
import { ServicioPreferencias, type AlmacenPreferencias } from "./preferencias";
import { Ranuras } from "./ranuras";
import { ahora } from "./reloj";
import { Tienda, type AlmacenTienda } from "./tienda";
import { montarContenido, RegistroVistas } from "./vistas";

export type NombreRegion = "encabezado" | "lateral" | "banda" | "contenido" | "superposiciones";

export interface App {
  readonly fechas: DateKit;
  readonly estado: EstadoApp;
  readonly tienda: Tienda;
  readonly preferencias: ServicioPreferencias;
  readonly vistas: RegistroVistas;
  readonly atajos: RegistroAtajos;
  readonly ranuras: Ranuras;
  readonly escrituras: ProveedorEscrituras;
  ponerEscrituras(p: ProveedorEscrituras): () => void;
  region(nombre: NombreRegion): HTMLElement;
  alMontar(fn: (app: App) => (() => void) | void): () => void;
  montar(raiz: HTMLElement): () => void;
}

export interface OpcionesApp {
  fechas: DateKit;
  almacen?: AlmacenTienda & AlmacenPreferencias;
}

const ALMACEN_RUST: AlmacenTienda & AlmacenPreferencias = {
  leerCache: modelo.leerCache,
  guardarCache: modelo.guardarCache,
  listarCuentas: modelo.listarCuentas,
  todoistDisponible: modelo.todoistDisponible,
  leerPreferencias: modelo.leerPreferencias,
  guardarPreferencias: modelo.guardarPreferencias,
};

export async function crearApp(o: OpcionesApp): Promise<App> {
  const almacen = o.almacen ?? ALMACEN_RUST;
  const preferencias = new ServicioPreferencias(almacen);
  const tienda = new Tienda(almacen, o.fechas, () => preferencias.actual.defaultCalendar);
  await Promise.all([preferencias.cargar(), tienda.cargar()]);
  const p = preferencias.actual;
  const estado = new EstadoApp(o.fechas, { hourHeight: p.hourHeight, sidebarVisible: p.sidebarVisible });
  estado.suscribir((c) => {
    if (c.campos.has("hourHeight") || c.campos.has("sidebarVisible")) {
      void preferencias.cambiar({ hourHeight: estado.hourHeight, sidebarVisible: estado.sidebarVisible });
    }
  });
  const atajos = new RegistroAtajos();
  const vistas = new RegistroVistas(atajos, estado);
  const ranuras = new Ranuras();
  const proveedores: ProveedorEscrituras[] = [
    crearProveedorOptimista(tienda, crearRemotoLocal(tienda), {
      recordarCalendario: (id) => void preferencias.cambiar({ defaultCalendar: id }),
      alTerminar: () => tienda.persistir(),
    }),
  ];
  const regiones = new Map<NombreRegion, HTMLElement>();
  const enMontaje: { fn: (app: App) => (() => void) | void; limpiar: (() => void) | null }[] = [];
  let montada = false;
  const correr = (x: (typeof enMontaje)[number]) => {
    x.limpiar = x.fn(app) ?? null;
  };

  const app: App = {
    fechas: o.fechas, estado, tienda, preferencias, vistas, atajos, ranuras,
    get escrituras() {
      return proveedores[proveedores.length - 1];
    },
    ponerEscrituras(prov) {
      proveedores.push(prov);
      return () => {
        const i = proveedores.lastIndexOf(prov);
        if (i > 0) proveedores.splice(i, 1);
      };
    },
    region(nombre) {
      const el = regiones.get(nombre);
      if (!el) throw new Error(`La región "${nombre}" no existe todavía. Qué hacer: llama app.montar(raiz) antes.`);
      return el;
    },
    alMontar(fn) {
      const x = { fn, limpiar: null as (() => void) | null };
      enMontaje.push(x);
      if (montada) correr(x);
      return () => {
        x.limpiar?.();
        x.limpiar = null;
        enMontaje.splice(enMontaje.indexOf(x), 1);
      };
    },
    montar(raiz) {
      raiz.classList.add("sfcal-esqueleto");
      raiz.replaceChildren();
      const crear = (nombre: NombreRegion, tag: string) => {
        const el = document.createElement(tag);
        el.dataset.region = nombre;
        regiones.set(nombre, el);
        return el;
      };
      const encabezado = crear("encabezado", "header");
      const cuerpo = document.createElement("div");
      cuerpo.dataset.region = "cuerpo";
      const lateral = crear("lateral", "aside");
      const principal = document.createElement("div");
      principal.dataset.region = "principal";
      principal.append(crear("banda", "div"), crear("contenido", "main"));
      cuerpo.append(lateral, principal);
      raiz.append(encabezado, cuerpo, crear("superposiciones", "div"));
      const lateralVisible = () => (lateral.dataset.visible = String(estado.sidebarVisible));
      lateralVisible();
      const q = estado.suscribir((c) => c.campos.has("sidebarVisible") && lateralVisible());
      const quitarContenido = montarContenido(regiones.get("contenido") as HTMLElement, app);
      const quitarTeclado = instalarTeclado(window, atajos);
      const quitarDepuracion = exponerDepuracion(app, raiz);
      montada = true;
      for (const x of enMontaje) correr(x);
      return () => {
        for (const x of enMontaje) {
          x.limpiar?.();
          x.limpiar = null;
        }
        montada = false;
        q();
        quitarContenido();
        quitarTeclado();
        quitarDepuracion();
        regiones.clear();
        raiz.replaceChildren();
      };
    },
  };
  return app;
}

export function resumenApp(app: App) {
  return {
    ahora: ahora().toISOString(),
    modo: app.estado.mode,
    foco: app.estado.focusDate.toISOString(),
    hourHeight: app.estado.hourHeight,
    carga: app.tienda.carga,
    calendarios: app.tienda.calendars.length,
    eventos: app.tienda.totalEventos(),
    cuentas: app.tienda.accounts.length,
    todoist: app.tienda.todoistAvailable,
    vistas: app.vistas.todas().map((v) => v.id),
  };
}

function exponerDepuracion(app: App, raiz: HTMLElement): () => void {
  const pintar = () => {
    const r = resumenApp(app);
    raiz.dataset.ahora = r.ahora;
    raiz.dataset.modo = r.modo;
    raiz.dataset.foco = r.foco;
    raiz.dataset.hourHeight = String(r.hourHeight);
    raiz.dataset.tienda = r.carga;
    raiz.dataset.calendarios = String(r.calendarios);
    raiz.dataset.eventos = String(r.eventos);
  };
  pintar();
  const q1 = app.estado.suscribir(pintar);
  const q2 = app.tienda.suscribir(pintar);
  (window as unknown as { __sfcal?: unknown }).__sfcal = {
    resumen: () => resumenApp(app),
    ahora: () => ahora().toISOString(),
  };
  return () => {
    q1();
    q2();
    delete (window as unknown as { __sfcal?: unknown }).__sfcal;
  };
}
