export type ModoBiblioteca =
  | { tipo: "local" }
  | { tipo: "nube"; anfitrion: string }
  | { tipo: "incompleta"; problema: string };

let actual: ModoBiblioteca = { tipo: "local" };

export const modoActual = (): ModoBiblioteca => actual;
export const fijarModo = (m: ModoBiblioteca): void => { actual = m; };

export const esLocal = (m: ModoBiblioteca = actual): boolean => m.tipo === "local";

export const usaNube = (m: ModoBiblioteca = actual): boolean => m.tipo === "nube";

export function destinoComando(comando: string, m: ModoBiblioteca = actual): string {
  if (comando === "rutas" || m.tipo === "local") return `biblioteca_${comando}`;
  return `plugin:nube|${comando}`;
}

export const avisoDeArranque = (m: ModoBiblioteca = actual): string | null => (m.tipo === "incompleta" ? `⚠︎ ${m.problema}` : null);
