import { MODOS, type App } from "../app";

export function activarVistaVacia(app: App): void {
  for (const m of MODOS) {
    app.vistas.registrar({
      ...m,
      alias: m.id === "day" ? ["D"] : m.id === "week" ? ["W"] : undefined,
      montar(contenedor) {
        const s = document.createElement("section");
        s.dataset.vista = m.id;
        s.dataset.vacia = "1";
        s.textContent = m.titulo;
        contenedor.append(s);
      },
    });
  }
}
