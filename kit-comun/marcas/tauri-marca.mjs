import { spawnSync } from "node:child_process";
import { existsSync } from "node:fs";
import { join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { CARPETA_MARCAS, leerJson } from "./nucleo.mjs";

export function argumentosTauri(marca, plataforma, subcomando, resto = []) {
  const extra = plataforma === "darwin" && marca.binarioMac ? ["--config", JSON.stringify({ mainBinaryName: marca.binarioMac })] : [];
  return [subcomando, "--config", `src-tauri/${marca.conf}`, ...extra, ...resto];
}

function principal() {
  const cwd = process.cwd();
  const argv = process.argv.slice(2);
  const mostrar = argv.includes("--mostrar");
  const limpio = argv.filter((a) => a !== "--mostrar");
  const i = limpio.indexOf("--marca");
  const id = limpio[i + 1];
  const [subcomando, ...resto] = limpio.filter((_, k) => k !== i && k !== i + 1);
  const app = leerJson(join(cwd, "package.json")).name;
  const marca = leerJson(join(CARPETA_MARCAS, "marcas.json")).apps[app]?.marcas[id];
  if (i < 0 || !marca || !subcomando) { console.error(`uso: tauri-marca --marca <id> <subcomando> (app "${app}", marca "${id}")`); process.exit(2); }
  const args = argumentosTauri(marca, process.platform, subcomando, resto);
  if (mostrar) return console.log(JSON.stringify(args));
  const tauri = join(cwd, "node_modules", "@tauri-apps", "cli", "tauri.js");
  if (!existsSync(tauri)) { console.error(`falta ${tauri}; corre npm ci`); process.exit(2); }
  process.exit(spawnSync(process.execPath, [tauri, ...args], { cwd, stdio: "inherit" }).status ?? 1);
}

if (fileURLToPath(import.meta.url) === resolve(process.argv[1])) principal();
