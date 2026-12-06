export interface Trozo { texto: string; negrita: boolean; cursiva: boolean; codigo: boolean; liga: string | null }

export type Bloque =
  | { tipo: "titulo"; nivel: number; trozos: Trozo[] }
  | { tipo: "parrafo"; trozos: Trozo[] }
  | { tipo: "punto"; orden: number | null; nivel: number; trozos: Trozo[] }
  | { tipo: "cita"; trozos: Trozo[] }
  | { tipo: "codigo"; cuerpo: string; lenguaje: string | null }
  | { tipo: "regla" }
  | { tipo: "tabla"; cabeza: Trozo[][]; filas: Trozo[][][] }
  | { tipo: "ficha"; pares: [string, string][] };

const trozo = (texto: string, resto: Partial<Trozo> = {}): Trozo => ({ texto, negrita: false, cursiva: false, codigo: false, liga: null, ...resto });

const recortar = (s: string) => s.replace(/^[\t\p{Zs}]+|[\t\p{Zs}]+$/gu, "");
const letraONumero = (c: string | undefined) => c !== undefined && /[\p{L}\p{N}\p{M}]/u.test(c);
const todo = (s: string, c: string) => [...s].every((x) => x === c);

function indice(cs: string[], desde: number, hasta: string): number | null {
  for (let i = desde; i < cs.length; i++) {
    if (cs[i] === hasta) return i;
    if (cs[i] === "\n") return null;
  }
  return null;
}

export function enLinea(s: string): Trozo[] {
  const out: Trozo[] = [];
  let buf = "";
  let neg = false, cur = false;
  const cs = [...s];
  let i = 0;
  const volcar = () => { if (buf !== "") { out.push(trozo(buf, { negrita: neg, cursiva: cur })); buf = ""; } };

  while (i < cs.length) {
    const c = cs[i];
    if (c === "`") {
      let j = i + 1;
      while (j < cs.length && cs[j] !== "`") j++;
      if (j < cs.length) {
        volcar();
        out.push(trozo(cs.slice(i + 1, j).join(""), { codigo: true }));
        i = j + 1;
        continue;
      }
    }
    if (c === "[") {
      const cierre = indice(cs, i + 1, "]");
      if (cierre !== null && cierre + 1 < cs.length && cs[cierre + 1] === "(") {
        const fin = indice(cs, cierre + 2, ")");
        if (fin !== null) {
          volcar();
          const url = cs.slice(cierre + 2, fin).join("");
          for (const t of enLinea(cs.slice(i + 1, cierre).join(""))) out.push({ ...t, liga: url, negrita: t.negrita || neg });
          i = fin + 1;
          continue;
        }
      }
    }
    if (c === "*" || c === "_") {
      const doble = i + 1 < cs.length && cs[i + 1] === c;
      const pegado = c === "_" && ((i > 0 && letraONumero(cs[i - 1])) || (i + 1 < cs.length && !doble && letraONumero(cs[i + 1]) && i > 0));
      if (!pegado) {
        volcar();
        if (doble) { neg = !neg; i += 2; } else { cur = !cur; i += 1; }
        continue;
      }
    }
    buf += c;
    i++;
  }
  volcar();
  return out.length === 0 ? [trozo(s)] : out;
}

const esSeparadorTabla = (s: string) => {
  const t = recortar(s);
  return t.startsWith("|") && [...t].every((c) => "|-: ".includes(c)) && t.includes("-");
};

function celdas(s: string): Trozo[][] {
  let t = recortar(s);
  if (t.startsWith("|")) t = t.slice(1);
  if (t.endsWith("|")) t = t.slice(0, -1);
  return t.split("|").map((c) => enLinea(recortar(c)));
}

function punto(cruda: string): { orden: number | null; nivel: number; texto: string } | null {
  let sangria = 0;
  for (const c of cruda) { if (c === " ") sangria += 1; else if (c === "\t") sangria += 4; else break; }
  const l = recortar(cruda);
  const nivel = Math.min(3, Math.floor(sangria / 2));
  for (const m of ["- ", "* ", "+ "]) if (l.startsWith(m)) return { orden: null, nivel, texto: l.slice(2) };
  const d = /^\d+/.exec(l);
  if (d && l.slice(d[0].length).startsWith(". ")) return { orden: Number(d[0]), nivel, texto: l.slice(d[0].length + 2) };
  return null;
}

export function analizar(md: string): Bloque[] {
  const out: Bloque[] = [];
  const lineas = md.split("\n");
  let i = 0;

  if (recortar(lineas[0] ?? "") === "---") {
    let j = 1;
    const pares: [string, string][] = [];
    while (j < lineas.length && recortar(lineas[j]) !== "---") {
      const l = lineas[j];
      const dos = l.indexOf(":");
      if (dos >= 0 && !l.startsWith(" ")) {
        let v = recortar(l.slice(dos + 1));
        if (v.startsWith('"') && v.endsWith('"') && [...v].length > 1) v = [...v].slice(1, -1).join("");
        pares.push([recortar(l.slice(0, dos)), v]);
      } else if (pares.length > 0) {
        const [k, v] = pares.pop() as [string, string];
        pares.push([k, `${v} ${recortar(l)}`]);
      }
      j++;
    }
    if (j < lineas.length) { out.push({ tipo: "ficha", pares }); i = j + 1; }
  }

  let parrafo: string[] = [];
  const cerrarParrafo = () => {
    if (parrafo.length === 0) return;
    out.push({ tipo: "parrafo", trozos: enLinea(parrafo.join(" ")) });
    parrafo = [];
  };

  while (i < lineas.length) {
    const cruda = lineas[i];
    const l = recortar(cruda);

    if (l.startsWith("```") || l.startsWith("~~~")) {
      cerrarParrafo();
      const valla = l.slice(0, 3);
      const lenguaje = recortar(l.slice(3));
      const cuerpo: string[] = [];
      i++;
      while (i < lineas.length && !recortar(lineas[i]).startsWith(valla)) { cuerpo.push(lineas[i]); i++; }
      i++;
      out.push({ tipo: "codigo", cuerpo: cuerpo.join("\n"), lenguaje: lenguaje === "" ? null : lenguaje });
      continue;
    }

    if (l === "") { cerrarParrafo(); i++; continue; }

    if ([...l].length >= 3 && (todo(l, "-") || todo(l, "*") || todo(l, "_"))) {
      cerrarParrafo(); out.push({ tipo: "regla" }); i++; continue;
    }

    if (l.startsWith("#")) {
      const n = /^#+/.exec(l)?.[0].length ?? 0;
      if (n <= 6 && l.slice(n).startsWith(" ")) {
        cerrarParrafo();
        out.push({ tipo: "titulo", nivel: n, trozos: enLinea(l.slice(n + 1)) });
        i++;
        continue;
      }
    }

    if (l.startsWith("|") && i + 1 < lineas.length && esSeparadorTabla(lineas[i + 1])) {
      cerrarParrafo();
      const cabeza = celdas(l);
      i += 2;
      const filas: Trozo[][][] = [];
      while (i < lineas.length && recortar(lineas[i]).startsWith("|")) { filas.push(celdas(lineas[i])); i++; }
      out.push({ tipo: "tabla", cabeza, filas });
      continue;
    }

    if (l.startsWith(">")) {
      cerrarParrafo();
      const cuerpo: string[] = [];
      while (i < lineas.length) {
        const c = recortar(lineas[i]);
        if (!c.startsWith(">")) break;
        cuerpo.push(recortar(c.slice(1)));
        i++;
      }
      out.push({ tipo: "cita", trozos: enLinea(cuerpo.join(" ")) });
      continue;
    }

    const p = punto(cruda);
    if (p) {
      cerrarParrafo();
      out.push({ tipo: "punto", orden: p.orden, nivel: p.nivel, trozos: enLinea(p.texto) });
      i++;
      continue;
    }

    parrafo.push(l);
    i++;
  }
  cerrarParrafo();
  return out;
}
