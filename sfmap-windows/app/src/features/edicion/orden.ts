
export type Movimiento = "alFrente" | "adelante" | "atras" | "alFondo";

export const NOMBRE_MOVIMIENTO: Record<Movimiento, string> = {
  alFrente: "traer al frente",
  adelante: "una capa adelante",
  atras: "una capa atras",
  alFondo: "enviar al fondo",
};

export function reordenar(ids: readonly string[], seleccion: ReadonlySet<string>, mov: Movimiento): string[] | null {
  const sel = ids.filter((id) => seleccion.has(id));
  if (sel.length === 0 || sel.length >= ids.length) return null;

  let out = ids.slice();
  switch (mov) {
    case "alFrente":
      out = [...ids.filter((id) => !seleccion.has(id)), ...sel];
      break;
    case "alFondo":
      out = [...sel, ...ids.filter((id) => !seleccion.has(id))];
      break;
    case "adelante":
      for (let i = out.length - 2; i >= 0; i--) {
        if (seleccion.has(out[i]) && !seleccion.has(out[i + 1])) [out[i], out[i + 1]] = [out[i + 1], out[i]];
      }
      break;
    case "atras":
      for (let i = 1; i < out.length; i++) {
        if (seleccion.has(out[i]) && !seleccion.has(out[i - 1])) [out[i], out[i - 1]] = [out[i - 1], out[i]];
      }
      break;
  }
  return out.every((id, i) => id === ids[i]) ? null : out;
}

export function juntar(ids: readonly string[], grupo: ReadonlySet<string>): string[] | null {
  const miembros = ids.filter((id) => grupo.has(id));
  if (miembros.length < 2) return null;
  const resto = ids.filter((id) => !grupo.has(id));
  let masAlto = -1;
  for (let i = ids.length - 1; i >= 0; i--) if (grupo.has(ids[i])) { masAlto = i; break; }
  if (masAlto < 0) return null;
  const corte = ids.slice(0, masAlto).filter((id) => !grupo.has(id)).length;
  const out = [...resto.slice(0, corte), ...miembros, ...resto.slice(corte)];
  return out.every((id, i) => id === ids[i]) ? null : out;
}
