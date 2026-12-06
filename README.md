# Calendario Z y Mapa Z

Dos apps de escritorio para Windows y Mac que trabajan juntas:

- **Calendario Z** (`sfcal-windows/app`): tus eventos de Google Calendar y tus tareas de Todoist en una sola ventana,
  con vistas de día, semana, mes, año, agenda y tablero.
- **Mapa Z** (`sfmap-windows/app`): un lienzo para ordenar ideas, procesos y planes de tu negocio. Trae plantillas
  listas (Mapa de Claridad, Tu negocio, Tu trabajo, Tu camino) y muestra los eventos del día y las tareas de Calendario Z.

Las dos se pueden manejar desde un asistente de IA por MCP y por una API local (ver "Usarlas desde un asistente de IA").

Para el taller: [`taller/README.md`](taller/README.md).

## Qué hay en este repositorio

| Carpeta | Qué es |
|---|---|
| `sfcal-windows/app` | Código de Calendario Z (Tauri 2: Rust + TypeScript) |
| `sfmap-windows/app` | Código de Mapa Z (Tauri 2: Rust + TypeScript) |
| `sfmap-windows/plantillas` | Plantillas de Mapa Z (`.sfmap`) con su vista previa |
| `sfcal-windows/datos-ejemplo` | Generador de un calendario de ejemplo con datos falsos, y casos de prueba |
| `skills/sistema-de-habitos` | Skill para Claude Code: tareas, hábitos, calendario y diario hablándole al agente |
| `taller` | Material del taller: guía, hoja de ejemplo |
| `kit-comun/marcas` | Nombre, ícono e identificadores de cada app, en un solo archivo (`marcas.json`) |
| `docs/contrato-mcp-api.md` | Contrato técnico de la API local y del servidor MCP de las dos apps |

## Requisitos

- Node.js 20 o superior.
- Rust estable (`rustup`).
- Windows: Microsoft C++ Build Tools y WebView2 (viene con Windows 10 y 11 actualizados).
- Mac: herramientas de línea de comandos de Xcode (`xcode-select --install`).

La guía de requisitos de Tauri 2 detalla cada sistema: https://v2.tauri.app/start/prerequisites/

## Clonar en una ruta corta (Windows)

En Windows, una ruta larga hace fallar la compilación de Rust (error `LNK1104`). Clona en una carpeta corta:

```powershell
git clone https://github.com/Johann-Valderrama/calendario-z-mapa-z.git C:\kz
```

## Correr cada app desde el código

```powershell
cd C:\kz\sfcal-windows\app
npm ci
npm run tauri dev
```

Para Mapa Z, lo mismo en `C:\kz\sfmap-windows\app`. La primera compilación de Rust tarda varios minutos. Las dos
usan el puerto 1420 en modo desarrollo: corre una a la vez con `tauri dev`.

Compilar el ejecutable (sin instalador):

```powershell
npm run tauri build -- --no-bundle
```

El ejecutable queda en `src-tauri\target\release\` (`sfcal.exe` o `sfmap.exe`).

En Mac, Calendario Z se compila con `npm run tauri:mac`.

## Pruebas

En la carpeta de cada app:

```powershell
npm ci
npx vitest run
cd src-tauri
cargo test
```

## Carpetas de datos

| App | Windows | Mac |
|---|---|---|
| Calendario Z | `%APPDATA%\calendario-z` | `~/.calendario-z` |
| Mapa Z | `%APPDATA%\mapa-z` | `~/Library/Application Support/mapa-z` |

Con `--local-dir <carpeta>` cada app usa esa carpeta en lugar de la suya, sin tocar tus datos reales. Sirve para
probar con el calendario de ejemplo (ver `taller/README.md`).

## Conectar Google y Todoist

- **Google Calendar:** Calendario Z trae un asistente "Conectar mi Google" con capturas paso a paso. Cada persona usa
  su propia llave de Google (un proyecto gratuito de Google Cloud); los datos no pasan por ningún servidor intermedio.
- **Todoist:** se pega el token personal de Todoist dentro de la app (Ajustes de Todoist, Integraciones). Nunca lo
  pegues en un chat.

## Usarlas desde un asistente de IA (MCP)

Cada app es también su propio servidor MCP: el mismo ejecutable lanzado con `--mcp` (transporte stdio). La app debe
estar instalada; si está cerrada, el servidor la abre.

```json
{
  "mcpServers": {
    "calendario-z": { "command": "C:\\ruta\\a\\sfcal.exe", "args": ["--mcp"] },
    "mapa-z": { "command": "C:\\ruta\\a\\sfmap.exe", "args": ["--mcp"] }
  }
}
```

- Calendario Z: `sfcal_estado`, `sfcal_listar`, `sfcal_crear_evento`, `sfcal_crear_tarea`, `sfcal_cambiar`,
  `sfcal_borrar`. Borrar es en dos pasos y solo si la persona activó "Permitir que los agentes borren" en los ajustes.
- Mapa Z: `sfmap_estado`, `sfmap_mapas`, `sfmap_leer`, `sfmap_seleccion`, `sfmap_abrir`, `sfmap_crear`,
  `sfmap_cambiar`. Ninguna herramienta de Mapa Z es irreversible.

El detalle (esquemas, errores, idempotencia, límites) está en [`docs/contrato-mcp-api.md`](docs/contrato-mcp-api.md).

Los nombres técnicos (`sfcal`, `sfmap`, la extensión `.sfmap`, los nombres de los ejecutables) se conservan a
propósito: son los que usan los archivos, las herramientas MCP y las configuraciones.

## Qué cambió respecto a la idea original

Ver [`DIFERENCIAS.md`](DIFERENCIAS.md).

## Licencia y créditos

Código bajo licencia MIT ([`LICENSE`](LICENSE)). Créditos y fuentes tipográficas: [`CREDITOS.md`](CREDITOS.md).
