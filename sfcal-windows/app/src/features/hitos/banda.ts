import type { App } from "../app";
import { hitosDeLaBanda, tinteDe } from "./hitos";
import { medirAvanceLetra, trackingRotulo } from "./rotulo";

export function montarBanda(region: HTMLElement, app: App): () => void {
  region.classList.add("sfhi-banda");
  region.dataset.testid = "hitos-banda";

  let medido: string | null = null;
  const tracking = () =>
    (medido ??= trackingRotulo(medirAvanceLetra(getComputedStyle(document.documentElement).getPropertyValue("--sf-font-mono"))));

  const pintar = () => {
    const hitos = hitosDeLaBanda(app);
    region.hidden = hitos.length === 0;
    region.dataset.cuenta = String(hitos.length);
    region.replaceChildren(
      ...hitos.map(({ nivel, evento }) => {
        const chip = document.createElement("div");
        chip.className = "sfhi-chip";
        chip.dataset.testid = "hito";
        chip.dataset.nivel = nivel;
        chip.dataset.tinte = tinteDe(nivel);
        chip.dataset.eventoId = evento.id;
        const barra = document.createElement("span");
        barra.className = "sfhi-barra";
        const cuerpo = document.createElement("span");
        cuerpo.className = "sfhi-cuerpo";
        const rotulo = document.createElement("span");
        rotulo.className = "sfhi-nivel";
        rotulo.textContent = nivel;
        rotulo.style.setProperty("--sfhi-letras", String(nivel.length));
        rotulo.style.setProperty("--sfhi-tracking", tracking());
        const titulo = document.createElement("span");
        titulo.className = "sfhi-titulo";
        titulo.textContent = evento.summary;
        cuerpo.append(rotulo, titulo);
        chip.append(barra, cuerpo);
        return chip;
      }),
    );
  };

  const quitar = [
    app.estado.suscribir((c) => (c.campos.has("mode") || c.campos.has("focusDate")) && pintar()),
    app.tienda.suscribir((campos) => (campos.has("calendars") || campos.has("events") || campos.has("hidden")) && pintar()),
  ];
  pintar();
  return () => {
    quitar.forEach((q) => q());
    region.classList.remove("sfhi-banda");
    delete region.dataset.testid;
    delete region.dataset.cuenta;
    region.hidden = false;
    region.replaceChildren();
  };
}
