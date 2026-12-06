export const programarConTemporizador = (tarea: () => void, cadaMs: number): (() => void) => {
  const id = setInterval(tarea, cadaMs);
  return () => clearInterval(id);
};

export const alVolverALaVentana = (cb: () => void): (() => void) => {
  window.addEventListener("focus", cb);
  return () => window.removeEventListener("focus", cb);
};
