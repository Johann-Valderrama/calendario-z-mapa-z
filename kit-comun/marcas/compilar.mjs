import { spawnSync } from "node:child_process";
import { existsSync } from "node:fs";
import { join } from "node:path";
import { CARPETA_MARCAS, leerJson } from "./nucleo.mjs";
import { generar } from "./generar.mjs";

const cwd = process.cwd();
const nombreApp = leerJson(join(cwd, "package.json")).name;
const fuente = leerJson(join(CARPETA_MARCAS, "marcas.json"));
const app = fuente.apps[nombreApp];
if (!app) { console.error(`compilar: "${nombreApp}" no esta en marcas.json`); process.exit(2); }

const i = process.argv.indexOf("--marca");
const ids = Object.keys(app.marcas);
const id = i >= 0 ? process.argv[i + 1] : ids.find((x) => app.marcas[x].porDefecto);
if (!app.marcas[id]) { console.error(`compilar: marca "${id}" desconocida para ${nombreApp}; las que hay: ${ids.join(", ")}`); process.exit(2); }

const cambios = generar({ app: nombreApp });
for (const c of cambios) console.log(`marca: escrito ${c}`);
console.log(`marca: ${nombreApp} / ${id} (modo de Vite "${app.marcas[id].modoVite}")`);

function correr(etiqueta, ...args) {
  const r = spawnSync(process.execPath, args, { cwd, stdio: "inherit" });
  if (r.status !== 0) { console.error(`compilar: fallo ${etiqueta} (salida ${r.status})`); process.exit(r.status ?? 1); }
}
const bin = (...partes) => {
  const ruta = join(cwd, "node_modules", ...partes);
  if (!existsSync(ruta)) { console.error(`compilar: falta ${ruta}; corre npm ci`); process.exit(2); }
  return ruta;
};
correr("tsc", bin("typescript", "bin", "tsc"), "--noEmit");
const modo = app.marcas[id].porDefecto ? [] : ["--mode", app.marcas[id].modoVite];
correr("vite build", bin("vite", "bin", "vite.js"), "build", ...modo);
