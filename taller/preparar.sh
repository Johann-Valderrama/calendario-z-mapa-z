#!/usr/bin/env bash
set -euo pipefail

CARPETA="${CARPETA:-$HOME/taller-z}"
AHORA="${AHORA:-2026-12-09T10:30:00-05:00}"
REINICIAR=0
for a in "$@"; do
  case "$a" in
    --reiniciar) REINICIAR=1 ;;
    *) echo "uso: ./preparar.sh [--reiniciar]   (variables opcionales: CARPETA, AHORA, CALENDARIO_Z, MAPA_Z)"; exit 2 ;;
  esac
done

RAIZ="$(cd "$(dirname "$0")/.." && pwd)"

primero_que_exista() {
  for c in "$@"; do [ -x "$c" ] && { echo "$c"; return 0; }; done
  return 1
}

command -v node >/dev/null || { echo "Falta Node.js: instálalo desde https://nodejs.org"; exit 1; }

SFCAL="${CALENDARIO_Z:-$(primero_que_exista \
  "/Applications/Calendario Z.app/Contents/MacOS/Calendario Z" \
  "$HOME/Applications/Calendario Z.app/Contents/MacOS/Calendario Z" \
  "$RAIZ/sfcal-windows/app/src-tauri/target/release/sfcal" || true)}"
SFMAP="${MAPA_Z:-$(primero_que_exista \
  "/Applications/Mapa Z.app/Contents/MacOS/sfmap" \
  "$HOME/Applications/Mapa Z.app/Contents/MacOS/sfmap" \
  "$RAIZ/sfmap-windows/app/src-tauri/target/release/sfmap" || true)}"

[ -n "$SFCAL" ] || { echo "No encuentro Calendario Z. Instálalo o compílalo (npm ci && npm run tauri:mac en sfcal-windows/app), o pon su ejecutable en CALENDARIO_Z."; exit 1; }
[ -n "$SFMAP" ] || { echo "No encuentro Mapa Z. Instálalo o compílalo (npm ci && npm run tauri build -- --no-bundle en sfmap-windows/app), o pon su ejecutable en MAPA_Z."; exit 1; }

CALENDARIO="$CARPETA/calendario"
BIBLIOTECA="$CARPETA/mapa"

if [ "$REINICIAR" = 1 ] && [ -d "$CARPETA" ]; then
  rm -rf "$CARPETA"
fi

if [ ! -d "$CALENDARIO" ]; then
  echo "Creando el calendario de ejemplo en $CALENDARIO"
  node "$RAIZ/sfcal-windows/datos-ejemplo/generar-fixture.mjs" "$CALENDARIO" --taller >/dev/null
fi

if [ ! -d "$BIBLIOTECA" ]; then
  mkdir -p "$BIBLIOTECA"
  for p in mapa-de-claridad/Mapa-de-Claridad.sfmap tu-negocio/Tu-negocio.sfmap \
           tu-negocio-borrador/Tu-negocio-borrador.sfmap tu-trabajo/Tu-trabajo.sfmap tu-camino/Tu-camino.sfmap; do
    echo "Cargando plantilla $(basename "$p")"
    "$SFMAP" --local-dir "$BIBLIOTECA" --portable-import "$RAIZ/sfmap-windows/plantillas/$p"
  done
fi

nohup "$SFCAL" --local-dir "$CALENDARIO" --ahora "$AHORA" --taller >/dev/null 2>&1 &
nohup "$SFMAP" --local-dir "$BIBLIOTECA" >/dev/null 2>&1 &

echo
echo "Listo. Calendario Z y Mapa Z quedaron abiertos con datos de ejemplo:"
echo "  Calendario: $CALENDARIO (hoy = $AHORA, versión de taller: todo se guarda solo en este equipo)"
echo "  Mapas:      $BIBLIOTECA (5 plantillas cargadas)"
echo "Tus datos y cuentas reales no se tocan. Para empezar de cero: ./preparar.sh --reiniciar"
