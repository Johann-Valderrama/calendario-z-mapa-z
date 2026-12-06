let visto = false;

export const lapizEnRango = (): boolean => visto;

export function seguirLapiz(): () => void {
  const a = (e: Event) => { const t = (e as PointerEvent).pointerType; if (t === "pen") visto = true; else if (t === "mouse") visto = false; };
  const fuera = (e: Event) => { const p = e as PointerEvent; if (p.pointerType === "pen" && !(p.relatedTarget instanceof Node)) visto = false; };
  const baja = () => { visto = false; };
  const alta = ["pointerdown", "pointermove", "pointerover"] as const;
  for (const t of alta) window.addEventListener(t, a, true);
  window.addEventListener("pointerout", fuera, true);
  window.addEventListener("pointerleave", fuera, true);
  window.addEventListener("pointercancel", baja, true);
  window.addEventListener("blur", baja);
  return () => {
    for (const t of alta) window.removeEventListener(t, a, true);
    window.removeEventListener("pointerout", fuera, true);
    window.removeEventListener("pointerleave", fuera, true);
    window.removeEventListener("pointercancel", baja, true);
    window.removeEventListener("blur", baja);
    visto = false;
  };
}
