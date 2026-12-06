#!/usr/bin/env python3
"""racha.py — racha, semana y heatmap de hábitos desde registro.csv.

Uso:
    python3 racha.py habitos/registro.csv
    python3 racha.py habitos/registro.csv --dias 140 --habitos habitos/habitos.md

Día cumplido = >=60% de los hábitos activos hechos.
Un día sin registro NO cuenta como cumplido (no se inventa).
"""
import argparse
import csv
import re
from collections import defaultdict
from datetime import date, timedelta
from pathlib import Path

UMBRAL = 0.6


def habitos_activos(md: Path) -> list:
    if not md.exists():
        return []
    claves = []
    for line in md.read_text(errors="ignore").splitlines():
        cols = [c.strip() for c in line.strip().strip("|").split("|")]
        if len(cols) >= 5 and cols[0] not in ("clave", "") and not re.match(r"^-+$", cols[0]):
            if cols[4].lower().startswith(("sí", "si", "yes")):
                claves.append(cols[0])
    return claves


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("csv")
    ap.add_argument("--habitos", default=None, help="habitos.md (default: junto al csv)")
    ap.add_argument("--dias", type=int, default=56)
    args = ap.parse_args()

    csv_path = Path(args.csv)
    md = Path(args.habitos) if args.habitos else csv_path.with_name("habitos.md")

    hechos = defaultdict(dict)
    if csv_path.exists():
        with open(csv_path, newline="") as f:
            for row in csv.DictReader(f):
                try:
                    d = date.fromisoformat(row["fecha"].strip())
                except (KeyError, ValueError):
                    continue
                hechos[d][row["habito"].strip()] = 1 if row["hecho"].strip() in ("1", "true", "sí", "si") else 0

    activos = habitos_activos(md) or sorted({h for v in hechos.values() for h in v})
    if not activos:
        print("Sin hábitos ni registros todavía.")
        return

    def pct(d):
        if d not in hechos:
            return None
        return sum(hechos[d].get(h, 0) for h in activos) / len(activos)

    def cumplido(d):
        p = pct(d)
        return p is not None and p >= UMBRAL

    hoy = date.today()
    racha, d = 0, hoy if cumplido(hoy) else hoy - timedelta(days=1)
    while cumplido(d):
        racha += 1
        d -= timedelta(days=1)

    semana = [hoy - timedelta(days=i) for i in range(hoy.weekday(), -1, -1)]
    registrados = [p for p in (pct(x) for x in semana) if p is not None]
    pct_semana = round(100 * sum(registrados) / len(semana)) if semana else 0

    print(f"Racha: {racha} día(s) · Semana: {pct_semana}% · Hábitos activos: {len(activos)}")

    por_habito = []
    ult7 = [hoy - timedelta(days=i) for i in range(7)]
    for h in activos:
        n = sum(hechos.get(x, {}).get(h, 0) for x in ult7)
        por_habito.append((n, h))
    por_habito.sort()
    print("Últimos 7 días: " + " · ".join(f"{h} {n}/7" for n, h in sorted(por_habito, reverse=True)))
    print(f"Más flojo: {por_habito[0][1]} ({por_habito[0][0]}/7)")

    inicio = hoy - timedelta(days=args.dias - 1)
    inicio -= timedelta(days=inicio.weekday())
    semanas = (hoy - inicio).days // 7 + 1
    print()
    for wd, nombre in enumerate(["L", "M", "X", "J", "V", "S", "D"]):
        fila = []
        for w in range(semanas):
            x = inicio + timedelta(days=w * 7 + wd)
            if x > hoy:
                fila.append(" ")
            else:
                p = pct(x)
                fila.append("·" if p is None else "█" if p >= UMBRAL else "▓" if p >= 0.3 else "░")
        print(f"{nombre} {''.join(fila)}")
    print("\n█ cumplido (≥60%)  ▓ 30-59%  ░ <30%  · sin registro")


if __name__ == "__main__":
    main()
