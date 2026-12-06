#!/usr/bin/env python3
"""diario_guard.py — candado anti-doble-proceso del diario.

PASO 0 del protocolo (references/diario.md). Antes de escribir NADA pregunta:
esta(s) foto(s), ¿ya se procesaron?

La huella es el md5 del archivo original, estampado en el header de la
transcripción (`md5:xxxxxxxxxx`). El nombre y la fecha mienten; el md5 no.

Uso:
    python3 diario_guard.py                       # autodetecta imágenes en ~/Downloads (<=36h)
    python3 diario_guard.py foto1.HEIC foto2.jpg  # explícito
    python3 diario_guard.py --dir ruta/diario     # carpeta del diario (default: ./habitos/diario)

Salida JSON: {"verdict": ..., "fotos": [...]}
  NUEVA         → correr el pipeline completo
  YA_PROCESADA  → no reescribir nada
  PARCIAL       → procesar solo las fotos nuevas
  IGNORADA      → todas están en .ignoradas
  SIN_FOTOS     → no se encontró nada: preguntar dónde está
"""
import argparse
import hashlib
import json
import time
from pathlib import Path

EXTS = {".heic", ".jpg", ".jpeg", ".png"}
VENTANA_H = 36


def md5(p: Path) -> str:
    h = hashlib.md5()
    with open(p, "rb") as f:
        for chunk in iter(lambda: f.read(1 << 20), b""):
            h.update(chunk)
    return h.hexdigest()[:10]


def huellas_registradas(diario: Path) -> dict:
    """{md5: archivo} leyendo los headers ya escritos."""
    out = {}
    for f in sorted(diario.glob("*.md")):
        txt = f.read_text(errors="ignore")[:1500]
        for tok in txt.replace("(", " ").replace(")", " ").replace(",", " ").split():
            t = tok.strip("`.;:")
            if t.startswith("md5:") and len(t) > 6:
                out[t[4:]] = f.name
    return out


def ignoradas(diario: Path) -> dict:
    f = diario / ".ignoradas"
    out = {}
    if f.exists():
        for line in f.read_text(errors="ignore").splitlines():
            line = line.strip()
            if line and not line.startswith("#"):
                h, _, motivo = line.partition(" ")
                out[h] = motivo.strip() or "sin motivo"
    return out


def autodetectar() -> list:
    downloads = Path.home() / "Downloads"
    if not downloads.exists():
        return []
    limite = time.time() - VENTANA_H * 3600
    fotos = [p for p in downloads.iterdir()
             if p.is_file() and p.suffix.lower() in EXTS and p.stat().st_mtime >= limite]
    return sorted(fotos, key=lambda p: p.stat().st_mtime)


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("fotos", nargs="*")
    ap.add_argument("--dir", default="habitos/diario")
    args = ap.parse_args()

    diario = Path(args.dir)
    diario.mkdir(parents=True, exist_ok=True)
    fotos = [Path(f) for f in args.fotos] if args.fotos else autodetectar()
    fotos = [f for f in fotos if f.exists()]

    if not fotos:
        print(json.dumps({"verdict": "SIN_FOTOS", "fotos": []}, ensure_ascii=False, indent=2))
        return

    registradas = huellas_registradas(diario)
    ign = ignoradas(diario)
    detalle = []
    for f in fotos:
        h = md5(f)
        if h in registradas:
            estado, donde = "YA_PROCESADA", registradas[h]
        elif h in ign:
            estado, donde = "IGNORADA", ign[h]
        else:
            estado, donde = "NUEVA", None
        detalle.append({"foto": str(f), "md5": h, "estado": estado, "donde": donde})

    estados = {d["estado"] for d in detalle}
    utiles = estados - {"IGNORADA"}
    if not utiles:
        verdict = "IGNORADA"
    elif utiles == {"NUEVA"}:
        verdict = "NUEVA"
    elif utiles == {"YA_PROCESADA"}:
        verdict = "YA_PROCESADA"
    else:
        verdict = "PARCIAL"

    print(json.dumps({"verdict": verdict, "fotos": detalle}, ensure_ascii=False, indent=2))


if __name__ == "__main__":
    main()
