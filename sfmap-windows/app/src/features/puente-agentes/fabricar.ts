import { crear, el, type Elemento, type Medidor } from "../modelo";

export interface Punto { x: number; y: number }

export type Pedido =
  | { tipo: "nota"; ref?: string; centro: Punto; texto?: string }
  | { tipo: "texto"; ref?: string; centro: Punto; texto: string; ancho?: number }
  | { tipo: "figura"; ref?: string; centro: Punto; forma: string; texto?: string; ancho?: number; alto?: number }
  | { tipo: "seccion"; ref?: string; centro: Punto; titulo?: string; ancho?: number; alto?: number }
  | { tipo: "tabla"; ref?: string; centro: Punto; celdas: string[][] }
  | { tipo: "codigo"; ref?: string; centro: Punto; codigo: string; lenguaje?: string }
  | { tipo: "conector"; ref?: string; desde: string; hasta: string };

const PREFIJOS: Record<string, string> = { nota: "sticky", texto: "text", seccion: "section", tabla: "table", codigo: "code", conector: "conn" };

const base36 = (n: number) => n.toString(36);

export function parteDeClave(semilla: string): string {
  const n = parseInt(semilla.slice(0, 10) || "0", 16);
  return (Number.isFinite(n) ? n : 0).toString(36).padStart(8, "0");
}

export const prefijoDe = (p: Pedido) => (p.tipo === "figura" ? p.forma : PREFIJOS[p.tipo]);

export const idsDerivados = (semilla: string, pedidos: readonly Pedido[]): string[] => {
  const a = parteDeClave(semilla);
  return pedidos.map((p, i) => `${prefijoDe(p)}-${a}-${base36(i)}`);
};

export interface Resuelto { ref: string | null; id: string; tipo: string; x: number; y: number; width: number; height: number }

export const resueltoDe = (e: Elemento, ref: string | undefined): Resuelto => ({
  ref: ref ?? null, id: el.id(e), tipo: el.tipo(e), x: el.x(e), y: el.y(e), width: el.ancho(e), height: el.alto(e),
});

function centrar(e: Elemento, c: Punto): Elemento {
  return { ...e, x: c.x - el.ancho(e) / 2, y: c.y - el.alto(e) / 2 };
}

export function fabricar(pedidos: readonly Pedido[], ids: readonly string[], z0: number, medidor: Medidor,
  destino: (v: string) => string, ahora = Date.now()): Elemento[] {
  let z = z0;
  const op = { ahora };
  return pedidos.map((p, i) => {
    let e: Elemento;
    switch (p.tipo) {
      case "nota": e = crear.nota(p.centro, z++, p.texto ?? "", medidor, op); break;
      case "texto": e = centrar(crear.textoLibre(p.centro, z++, p.texto, medidor, p.ancho, op), p.centro); break;
      case "figura": {
        const w = p.ancho ?? 180, h = p.alto ?? 120;
        e = crear.figura(p.forma, { x: p.centro.x - w / 2, y: p.centro.y - h / 2, width: w, height: h }, z++, p.texto ?? "", "drawn", medidor, op);
        break;
      }
      case "seccion": {
        const w = Math.max(160, p.ancho ?? 180), h = Math.max(120, p.alto ?? 120);
        e = crear.seccion({ x: p.centro.x - w / 2, y: p.centro.y - h / 2, width: w, height: h }, p.titulo ?? "Sección", op);
        break;
      }
      case "tabla": e = crear.tabla(p.centro, p.celdas, z++, medidor, op); break;
      case "codigo": e = crear.codigo(p.centro, p.codigo, z++, p.lenguaje ?? "ts", op); break;
      case "conector": e = crear.conector(destino(p.desde), destino(p.hasta), -1, undefined, undefined, op); break;
    }
    return { ...e, id: ids[i] };
  });
}
