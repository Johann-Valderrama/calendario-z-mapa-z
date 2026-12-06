import { existsSync, readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { caminoTinta, type ElementoCamino, type PuntoTinta } from "./motor";


const TOL = 0.5;

describe("caminoTinta (casos minimos)", () => {
  const p = (x: number, y: number, pr = 0.5): PuntoTinta => ({ x, y, p: pr, ix: 0, iy: 0, t: -1 });
  it("sin puntos no hay nada", () => expect(caminoTinta([], { grosor: 4, marcador: false })).toBeNull());
  it("un punto es un disco M + 4C + Z", () => {
    const c = caminoTinta([p(10, 10)], { grosor: 4, marcador: false })!;
    expect(c.map((e) => e[0]).join("")).toBe("MCCCCZ");
  });
  it("un trazo es M, Q..., Z", () => {
    const c = caminoTinta([p(0, 0), p(10, 0), p(20, 5), p(30, 0)], { grosor: 4, marcador: false })!;
    expect(c[0][0]).toBe("M");
    expect(c[c.length - 1][0]).toBe("Z");
    expect(c.slice(1, -1).every((e) => e[0] === "Q")).toBe(true);
  });
});

const ORIGINAL = process.env.SFMAP_ORIGINAL ?? "";
const ENTRADAS = `${ORIGINAL}/banco/trazos.json`;
const REFERENCIA = fileURLToPath(new URL("../../../../datos-ejemplo/referencias/tinta-contornos.json", import.meta.url));
const hay = ORIGINAL !== "" && existsSync(ENTRADAS) && existsSync(REFERENCIA);

type J = Record<string, unknown>;
const n = (v: unknown, d: number) => (typeof v === "number" ? v : d);

function aplanar(cam: readonly ElementoCamino[]): number[][] {
  const out: number[][] = [];
  let cx = 0, cy = 0;
  for (const e of cam) {
    if (e[0] === "M" || e[0] === "L") { out.push([e[1], e[2]]); cx = e[1]; cy = e[2]; }
    else if (e[0] === "Q") {
      for (let k = 1; k <= 8; k++) {
        const u = k / 8, v = 1 - u;
        out.push([v * v * cx + 2 * v * u * e[1] + u * u * e[3], v * v * cy + 2 * v * u * e[2] + u * u * e[4]]);
      }
      cx = e[3]; cy = e[4];
    } else if (e[0] === "C") {
      for (let k = 1; k <= 8; k++) {
        const u = k / 8, v = 1 - u, a = v * v * v, b = 3 * v * v * u, d = 3 * v * u * u, f = u * u * u;
        out.push([a * cx + b * e[1] + d * e[3] + f * e[5], a * cy + b * e[2] + d * e[4] + f * e[6]]);
      }
      cx = e[5]; cy = e[6];
    }
  }
  return out;
}

describe.skipIf(!hay)("caminoTinta contra la referencia (SFMAP_ORIGINAL)", () => {
  it("todos los trazos: mismos elementos y coordenadas dentro de 0,5", () => {
    const entradas = JSON.parse(readFileSync(ENTRADAS, "utf8")).casos as J[];
    const referencia = JSON.parse(readFileSync(REFERENCIA, "utf8")).casos as J[];
    expect(referencia.length).toBe(entradas.length);
    let trazos = 0, dentro = 0, peor = 0, donde = "";
    const fallos: string[] = [];
    referencia.forEach((oc, ci) => {
      const ec = entradas[ci];
      expect(oc.caso).toBe(ec.nombre);
      (oc.trazos as J[]).forEach((ot, ti) => {
        const et = (ec.trazos as J[])[ti];
        const pts: PuntoTinta[] = ((et.puntos as J[]) ?? []).map((q) => ({
          x: n(q.x, 0), y: n(q.y, 0), p: n(q.pressure, 0.5), ix: n(q.tiltX, 0), iy: n(q.tiltY, 0), t: n(q.t, -1),
        }));
        const cam = caminoTinta(pts, { grosor: n(et.size, 4), marcador: et.highlighter === true }) ?? [];
        const ref = ot.path as (string | number)[][];
        const id = `${oc.caso}#${ti}`;
        trazos++;
        let desv = 0, tipos = cam.length === ref.length;
        for (let i = 0; tipos && i < ref.length; i++) {
          if (cam[i][0] !== ref[i][0] || cam[i].length !== ref[i].length) { tipos = false; break; }
          for (let j = 1; j < ref[i].length; j++) desv = Math.max(desv, Math.abs((cam[i][j] as number) - (ref[i][j] as number)));
        }
        const plano = aplanar(cam), refPlano = ot.contorno as number[][];
        if (plano.length !== refPlano.length) tipos = false;
        else for (let i = 0; i < plano.length; i++)
          desv = Math.max(desv, Math.hypot(plano[i][0] - refPlano[i][0], plano[i][1] - refPlano[i][1]));
        if (!tipos) { fallos.push(`${id}: elementos ${cam.length} vs ${ref.length}`); return; }
        if (desv > peor) { peor = desv; donde = id; }
        if (desv <= TOL) dentro++; else fallos.push(`${id}: ${desv.toFixed(4)}`);
      });
    });
    console.log(`tinta: ${referencia.length} casos, ${trazos} trazos, ${dentro} dentro de ${TOL}; peor ${peor.toExponential(3)} en ${donde}`);
    expect(fallos).toEqual([]);
    expect(dentro).toBe(trazos);
  });
});
