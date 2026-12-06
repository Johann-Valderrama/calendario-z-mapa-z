let lapiz = false;

export const ultimoPunteroFueLapiz = (): boolean => lapiz;

export function anotarPuntero(tipo: string): void {
  if (tipo === "pen") lapiz = true;
  else if (tipo === "mouse" || tipo === "touch") lapiz = false;
}

export function seguirProcedencia(): () => void {
  const f = (e: Event) => anotarPuntero((e as PointerEvent).pointerType);
  const tipos = ["pointerdown", "pointermove", "pointerover"] as const;
  for (const t of tipos) window.addEventListener(t, f, true);
  return () => {
    for (const t of tipos) window.removeEventListener(t, f, true);
    lapiz = false;
  };
}
