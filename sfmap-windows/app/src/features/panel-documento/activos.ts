type Almacen = Pick<Storage, "getItem" | "setItem">;
const almacen = (): Almacen | null => { try { return localStorage; } catch { return null; } };

export const CLAVE_ACTIVOS = "sfmap.documentosActivos";

export function leerActivos(a: Almacen | null = almacen()): boolean {
  try { return a?.getItem(CLAVE_ACTIVOS) === "true"; } catch { return false; }
}

export function guardarActivos(v: boolean, a: Almacen | null = almacen()): void {
  try { a?.setItem(CLAVE_ACTIVOS, String(v)); } catch { }
}
