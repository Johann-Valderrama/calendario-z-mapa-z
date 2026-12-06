
export const ESCENAS = [
  "rail", "ajustes", "tinta", "figura", "barra", "puerto", "puerto-medio", "surtido", "paginas", "espacios", "oscuro", "claro",
  "nota", "conectar-medio", "diagonal", "flechas", "prueba", "sonda-tinta", "goma", "opsroom", "centro-de-mando", "barra-panel",
];

const PREFIJO = "[sfmap] ";
const esSonda = (l) => /^sonda \+\d+s · /.test(l);

export function normalizar(l) {
  return l
    .replace(/\b[a-z]+(?:-[a-z]+)*-[0-9a-z]{6,}-[0-9a-z]+\b/g, "<id>")
    .replace(/(?:[A-Za-z]:)?(?:[\\/][^\s\\/]+)*[\\/]([\w.-]+\.(?:png|json))/g, "$1")
    .replace(/\b(media|p50|p95|max)=[\d.]+/g, "$1=#")
    .replace(/\b(p50|p95) \+-?[\d.]+ ms/g, "$1 +# ms")
    .replace(/peor caso \d+ fps/g, "peor caso # fps")
    .replace(/· \d+ bytes ·/g, "· # bytes ·")
    .replace(/^(SONDA_TINTA foto \S+) \d+x\d+$/, "$1 #x#");
}

export function salidaDe(texto, escena) {
  const lineas = String(texto).split(/\r?\n/).filter((l) => l.startsWith(PREFIJO)).map((l) => l.slice(PREFIJO.length));
  const ini = lineas.indexOf(`escena: ${escena}`);
  if (ini < 0) return null;
  const propias = lineas.slice(ini);
  let fin = -1;
  propias.forEach((l, i) => { if (!esSonda(l)) fin = i; });
  return propias.filter((l, i) => !esSonda(l) || i > fin).map(normalizar);
}

export function comparar(esperada, obtenida) {
  if (!obtenida) return { igual: false, diferencias: ["la escena no corrio (no hay 'escena: <nombre>')"] };
  const diferencias = [];
  const n = Math.max(esperada.length, obtenida.length);
  for (let i = 0; i < n; i++) {
    if (esperada[i] !== obtenida[i]) diferencias.push(`#${i + 1} original: ${esperada[i] ?? "(nada)"} | windows: ${obtenida[i] ?? "(nada)"}`);
  }
  return { igual: diferencias.length === 0, diferencias };
}
