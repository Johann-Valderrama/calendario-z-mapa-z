export type NombreAccion = "recortar";

const registro = new Map<NombreAccion, () => void>();

export function registrarAccionBarra(nombre: NombreAccion, f: () => void): () => void {
  registro.set(nombre, f);
  return () => { if (registro.get(nombre) === f) registro.delete(nombre); };
}

export const accionBarra = (nombre: NombreAccion): (() => void) | undefined => registro.get(nombre);
