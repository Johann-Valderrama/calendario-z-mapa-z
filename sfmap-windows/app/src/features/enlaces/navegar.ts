import { leerEnlace } from "./destino";

export interface Puertas {
  paginaActual(): string | null;
  existePagina(id: string): boolean;
  abrirPagina(id: string): Promise<boolean>;
  existeElemento(id: string): boolean;
  enfocar(id: string): void;
  abrirUrl(url: string): Promise<void>;
  abrirDocumento(ruta: string): void;
  abrirApp(nombre: string, vista: string | null): Promise<void>;
  decir(texto: string, error: boolean): void;
}

export async function irA(liga: string, p: Puertas): Promise<void> {
  const d = leerEnlace(liga);
  if (!d) { p.decir(`⚠︎ no entendí el enlace: ${liga}`, true); return; }
  switch (d.tipo) {
    case "pagina":
      if (d.id === p.paginaActual()) { p.decir("ya estás en ese lienzo", false); return; }
      if (!p.existePagina(d.id)) { p.decir("⚠︎ no encontré ese lienzo", true); return; }
      await p.abrirPagina(d.id);
      return;
    case "elemento":
      if (p.existeElemento(d.id)) p.enfocar(d.id); else p.decir("⚠︎ no encontré esa zona", true);
      return;
    case "video":
    case "web":
      if (!/^https?:\/\//i.test(d.url)) { p.decir("⚠︎ solo se pueden abrir enlaces web (http o https)", true); return; }
      try { await p.abrirUrl(d.url); } catch (e) { p.decir(`⚠︎ ${e instanceof Error ? e.message : String(e)}`, true); }
      return;
    case "documento":
      p.abrirDocumento(d.ruta);
      return;
    case "app":
      await p.abrirApp(d.nombre, d.vista);
      return;
  }
}
