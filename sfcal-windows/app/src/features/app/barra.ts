const ANCHO_BARRA = "--sf-barra";

export function medirBarra(scroll: HTMLElement): () => void {
  const medir = () => scroll.style.setProperty(ANCHO_BARRA, `${scroll.offsetWidth - scroll.clientWidth}px`);
  medir();
  if (typeof ResizeObserver === "undefined") return () => {};
  const observador = new ResizeObserver(medir);
  observador.observe(scroll);
  for (const hijo of Array.from(scroll.children)) observador.observe(hijo);
  return () => observador.disconnect();
}
