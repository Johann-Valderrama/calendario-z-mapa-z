import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { defineConfig } from "vite";

const kitComun = fileURLToPath(new URL("../../kit-comun", import.meta.url));

const marcas = JSON.parse(readFileSync(new URL("./src/features/marca/marcas.json", import.meta.url), "utf8")) as Record<string, { nombre: string; carpeta: string }>;

export default defineConfig(({ mode }) => {
  const { nombre, carpeta } = marcas[mode] ?? marcas.interna;
  return {
    clearScreen: false,
    server: { port: 1420, strictPort: true, fs: { allow: [".", kitComun] } },
    resolve: { alias: { "@kit-comun": kitComun } },
    build: { target: "es2021" },
    define: { __MARCA_NOMBRE__: JSON.stringify(nombre), __MARCA_CARPETA__: JSON.stringify(carpeta) },
    plugins: [{ name: "marca-titulo", transformIndexHtml: (html: string) => html.replace(/<title>[^<]*<\/title>/, `<title>${nombre}</title>`) }],
  };
});
