import type { App } from "../app";

const ATRIBUTO = "data-cromo";

function crearCapa(testid: string, clase: string, alFondo: () => void): { capa: HTMLElement; tarjeta: HTMLElement } {
  const tarjeta = document.createElement("div");
  tarjeta.className = `sfcal-cr-tarjeta ${clase}`;
  tarjeta.setAttribute(ATRIBUTO, testid === "overlay-borrador" ? "tarjeta-borrador" : "tarjeta-detalle");
  const capa = document.createElement("div");
  capa.className = "sfcal-cr-capa";
  capa.dataset.testid = testid;
  capa.dataset.visible = "false";
  capa.append(tarjeta);
  capa.addEventListener("click", (ev) => {
    if (ev.target === capa) alFondo();
  });
  return { capa, tarjeta };
}

export function montarSuperposiciones(region: HTMLElement, app: App): () => void {
  const estado = app.estado;

  const banner = document.createElement("div");
  banner.className = "sfcal-cr-banner";
  banner.dataset.testid = "banner";
  banner.dataset.visible = "false";
  banner.setAttribute("role", "status");
  const contenedor = document.createElement("div");
  contenedor.className = "sfcal-cr-banner-contenedor";
  contenedor.append(banner);

  const borrador = crearCapa("overlay-borrador", "sfcal-cr-tarjeta--borrador", () => estado.poner({ draft: null, taskDraft: null }));
  const detalle = crearCapa("overlay-detalle", "sfcal-cr-tarjeta--detalle", () => estado.poner({ detailTaskId: null }));

  const pintarBanner = () => {
    const texto = app.tienda.banner;
    if (texto !== null) {
      banner.textContent = texto;
      banner.dataset.visible = "true";
    } else banner.dataset.visible = "false";
  };
  const pintarBorrador = () => {
    const tipo = estado.draft !== null ? "evento" : estado.taskDraft !== null ? "tarea" : null;
    borrador.capa.dataset.visible = String(tipo !== null);
    if (tipo) borrador.tarjeta.dataset.tipo = tipo;
  };
  const pintarDetalle = () => {
    detalle.capa.dataset.visible = String(estado.detailTaskId !== null);
  };
  region.append(contenedor, borrador.capa, detalle.capa);
  pintarBanner();
  pintarBorrador();
  pintarDetalle();

  const quitar = [
    app.tienda.suscribir((campos) => campos.has("banner") && pintarBanner()),
    estado.suscribir((c) => {
      if (c.campos.has("draft") || c.campos.has("taskDraft")) pintarBorrador();
      if (c.campos.has("detailTaskId")) pintarDetalle();
    }),
  ];
  return () => {
    quitar.forEach((f) => f());
    contenedor.remove();
    borrador.capa.remove();
    detalle.capa.remove();
  };
}

function tarjeta(app: App, cual: "tarjeta-borrador" | "tarjeta-detalle"): HTMLElement {
  const el = app.region("superposiciones").querySelector<HTMLElement>(`[${ATRIBUTO}="${cual}"]`);
  if (!el) throw new Error(`La tarjeta "${cual}" no existe todavía. Qué hacer: llama activarCromo(app) y app.montar(raiz) antes.`);
  return el;
}

export function tarjetaBorrador(app: App): HTMLElement {
  return tarjeta(app, "tarjeta-borrador");
}

export function tarjetaDetalle(app: App): HTMLElement {
  return tarjeta(app, "tarjeta-detalle");
}
