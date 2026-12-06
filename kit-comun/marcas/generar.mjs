import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { CARPETA_MARCAS, RAIZ, leerJson } from "./nucleo.mjs";

const jsonStr = (v) => JSON.stringify(String(v)).slice(1, -1);
const xmlStr = (v) => String(v).replace(/&/g, "&amp;").replace(/</g, "&lt;");

const regla = (nombre, re, valor, esperadas = 1, { opcional = false } = {}) => ({ nombre, re, valor, esperadas, opcional });

function parchar(texto, reglas, archivo) {
  let salida = texto;
  for (const r of reglas) {
    const hallazgos = [...salida.matchAll(r.re)].length;
    const esperadas = r.valor === undefined || r.valor === null ? 0 : r.esperadas;
    const aceptable = r.opcional ? hallazgos <= esperadas : hallazgos === esperadas;
    if (!aceptable) throw new Error(`${archivo}: la regla "${r.nombre}" encontro ${hallazgos} coincidencias y esperaba ${esperadas}`);
    if (!hallazgos) continue;
    salida = salida.replace(r.re, (_, a, _v, c) => a + r.valor + c);
  }
  return salida;
}

function reglasConf(marca) {
  const a = marca.asociacion;
  return [
    ...(marca.wxs ? [regla("template", /("template":\s*")([^"]*)(")/g, jsonStr(`instalador/${marca.wxs}`))] : []),
    regla("productName", /("productName":\s*")([^"]*)(")/g, jsonStr(marca.nombre)),
    regla("mainBinaryName", /("mainBinaryName":\s*")([^"]*)(")/g, marca.binario == null ? null : jsonStr(marca.binario)),
    regla("identifier", /("identifier":\s*")([^"]*)(")/g, jsonStr(marca.identifier)),
    regla("titulo de ventana", /("title":\s*")([^"]*)(")/g, jsonStr(marca.tituloVentana)),
    regla("longDescription", /("longDescription":\s*")([^"]*)(")/g, jsonStr(marca.descripcionLarga)),
    regla("upgradeCode", /("upgradeCode":\s*")([^"]*)(")/g, jsonStr(marca.upgradeCode)),
    regla("localePath", /("localePath":\s*")([^"]*)(")/g, jsonStr(`instalador/${marca.wxl}`)),
    regla("extension", /("ext":\s*\[\s*")([^"]*)(")/g, a ? jsonStr(a.extension) : null),
    regla("asociacion.nombre", /("name":\s*")([^"]*)(")/g, a ? jsonStr(a.nombre) : null),
    regla("asociacion.descripcion", /("description":\s*")([^"]*)(")/g, a ? jsonStr(a.descripcion) : null),
  ];
}

function parcharIconos(texto, marca, archivo) {
  const re = /("icon":\s*\[)([\s\S]*?)(\])/g;
  const n = [...texto.matchAll(re)].length;
  if (n !== 1) throw new Error(`${archivo}: se esperaba 1 lista "icon" y hay ${n}`);
  return texto.replace(re, (_, a, cuerpo, c) => a + cuerpo.replace(/"[^"/]+\//g, `"${jsonStr(marca.icono)}/`) + c);
}

function reglasWxl(marca) {
  const n = xmlStr(marca.nombre);
  return [
    regla("LaunchApp", /(<String Id="LaunchApp">Abrir )([^<]*)(<\/String>)/g, n),
    regla("DowngradeErrorMessage", /(<String Id="DowngradeErrorMessage">Ya hay una versión más nueva de )(.*?)( instalada\.<\/String>)/g, n),
    regla("PathEnvVarFeature", /(<String Id="PathEnvVarFeature">Agrega la carpeta de )(.*?)( a la variable de entorno)/g, n),
    regla("InstallAppFeature", /(<String Id="InstallAppFeature">Instala )(.*?)(\.<\/String>)/g, n),
  ];
}

function leer(ruta) {
  return readFileSync(ruta, "utf8");
}

export function planAplicar(raiz, marcasFuente, nombreApp, { soloMarca } = {}) {
  const app = marcasFuente.apps[nombreApp];
  const dirApp = join(raiz, app.ruta);
  const dirTauri = join(dirApp, "src-tauri");
  const ids = Object.keys(app.marcas);
  const porDefecto = ids.find((id) => app.marcas[id].porDefecto);
  if (!porDefecto) throw new Error(`${nombreApp}: ninguna marca tiene "porDefecto": true`);
  const cambios = [];
  const proponer = (ruta, despues) => {
    const antes = existsSync(ruta) ? leer(ruta) : null;
    if (antes !== despues) cambios.push({ ruta, antes, despues });
  };
  const sel = (id) => !soloMarca || id === soloMarca;

  for (const id of ids.filter(sel)) {
    const m = app.marcas[id];
    const rutaConf = join(dirTauri, m.conf);
    let conf = parchar(leer(rutaConf), reglasConf(m), rutaConf);
    conf = parcharIconos(conf, m, rutaConf);
    proponer(rutaConf, conf);
    const rutaWxl = join(dirTauri, "instalador", m.wxl);
    proponer(rutaWxl, parchar(leer(rutaWxl), reglasWxl(m), rutaWxl));
  }

  const rutaWxs = join(dirTauri, "instalador", "main.wxs");
  const reglaProgId = (progId) => [
    regla("ProgId", /(<ProgId Id=")([^."]*)(\.\{\{ext\}\})/g, progId == null ? null : xmlStr(progId)),
    regla("OpenWithProgids", /(Name=")([^."]*)(\.\{\{ext\}\}" Type="string")/g, progId == null ? null : xmlStr(progId), 1, { opcional: true }),
  ];
  const base = parchar(leer(rutaWxs), reglaProgId(app.progId), rutaWxs);
  proponer(rutaWxs, base);
  for (const id of ids.filter(sel)) {
    const m = app.marcas[id];
    if (!m.wxs) continue;
    const ruta = join(dirTauri, "instalador", m.wxs);
    proponer(ruta, parchar(base, reglaProgId(m.progId ?? app.progId), ruta));
  }

  const rutaPlist = join(dirTauri, "Info.plist");
  proponer(rutaPlist, parchar(leer(rutaPlist), [
    regla("CFBundleDevelopmentRegion", /(CFBundleDevelopmentRegion<\/key>\s*<string>)([^<]*)(<\/string>)/g, xmlStr(app.idioma)),
    regla("CFBundleLocalizations", /(CFBundleLocalizations<\/key>\s*<array>\s*<string>)([^<]*)(<\/string>)/g, xmlStr(app.idioma)),
  ], rutaPlist));

  const def = app.marcas[porDefecto];
  const rutaRs = join(dirTauri, "src", "marca.rs");
  proponer(rutaRs, parchar(leer(rutaRs), [
    regla("marca.rs: nombre por defecto", /(unwrap_or\(")([^"]*)("\))/g, jsonStr(def.nombre)),
    regla("marca.rs: carpeta esperada por defecto", /(assert_eq!\(super::carpeta\(\), ")([^"]*)("\))/g, jsonStr(def.carpetaDatos)),
  ], rutaRs));
  const rutaTs = join(dirApp, "src", "features", "marca", "index.ts");
  proponer(rutaTs, parchar(leer(rutaTs), [
    regla("index.ts: nombre por defecto", /(__MARCA_NOMBRE__ : ")([^"]*)(")/g, jsonStr(def.nombre)),
    regla("index.ts: carpeta por defecto", /(__MARCA_CARPETA__ : ")([^"]*)(")/g, jsonStr(def.carpetaDatos), 1, { opcional: true }),
  ], rutaTs));

  const aplanado = Object.fromEntries(ids.map((id) => [app.marcas[id].modoVite, { nombre: app.marcas[id].nombre, carpeta: app.marcas[id].carpetaDatos }]));
  proponer(join(dirApp, "src", "features", "marca", "marcas.json"), JSON.stringify(aplanado) + "\n");
  return cambios;
}

export function generar({ raiz = RAIZ, marcas = join(CARPETA_MARCAS, "marcas.json"), app, marca, escribir = true } = {}) {
  const fuente = typeof marcas === "string" ? leerJson(marcas) : marcas;
  const todos = [];
  for (const nombre of app ? [app] : Object.keys(fuente.apps)) {
    for (const c of planAplicar(raiz, fuente, nombre, { soloMarca: marca })) {
      if (escribir) {
        mkdirSync(dirname(c.ruta), { recursive: true });
        writeFileSync(c.ruta, c.despues);
      }
      todos.push(c.ruta);
    }
  }
  return todos;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const arg = (n) => (process.argv.includes(n) ? process.argv[process.argv.indexOf(n) + 1] : undefined);
  const verificar = process.argv.includes("--verificar");
  try {
    const cambios = generar({ raiz: arg("--raiz") ? resolve(arg("--raiz")) : RAIZ, marcas: arg("--marcas") ? resolve(arg("--marcas")) : undefined, app: arg("--app"), escribir: !verificar });
    for (const c of cambios) console.log(`${verificar ? "difiere" : "escrito"}: ${c}`);
    if (!cambios.length) console.log("marcas: todo coincide con marcas.json (0 archivos distintos)");
    process.exit(verificar && cambios.length ? 1 : 0);
  } catch (e) {
    console.error(`marcas: ${e.message}`);
    process.exit(2);
  }
}
