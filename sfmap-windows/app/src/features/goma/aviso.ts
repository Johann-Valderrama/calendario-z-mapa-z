import { registrarSuperposicion, type Lienzo } from "../lienzo";
import { conAlfa, temaDe } from "../tema";

interface Aviso { texto: string; muestra: number; pintada: number; alfa: number }
const avisos = new WeakMap<Lienzo, Aviso>();
const relojes = new WeakMap<Lienzo, ReturnType<typeof setInterval>>();

export function mostrarAviso(l: Lienzo, texto: string, muestra: number): void {
  const desde = avisos.get(l)?.pintada ?? muestra;
  avisos.set(l, { texto, muestra, pintada: desde, alfa: 1 });
  l.redibujar();
  clearInterval(relojes.get(l));
  let vividos = 0;
  relojes.set(l, setInterval(() => {
    vividos += 1 / 30;
    const h = avisos.get(l);
    if (h && Math.abs(h.pintada - h.muestra) > 0.05) { h.pintada += (h.muestra - h.pintada) * 0.34; l.redibujar(); }
    if (vividos < 0.9) return;
    const a = 1 - (vividos - 0.9) / 0.3;
    if (a <= 0) { avisos.delete(l); clearInterval(relojes.get(l)); relojes.delete(l); } else if (h) h.alfa = a;
    l.redibujar();
  }, 1000 / 30));
}

export const avisoActual = (l: Lienzo): string | null => avisos.get(l)?.texto ?? null;

export function activarAviso(): () => void {
  return registrarSuperposicion({
    id: "goma:hud", orden: 900, espacio: "pantalla",
    pintar(ctx, info, l) {
      const a = avisos.get(l);
      if (!a) return;
      const t = temaDe(info.tema);
      ctx.save();
      ctx.font = `600 12px "JetBrains Mono",ui-monospace,Consolas,monospace`;
      const medida = ctx.measureText(a.texto).width;
      const hueco = Math.min(a.muestra, 26), d = Math.min(Math.max(a.pintada, 1), 26), alto = 34;
      const ancho = medida + hueco + 34;
      const x = (info.camara.ancho - ancho) / 2, y = info.camara.alto - alto - 26;
      ctx.globalAlpha = a.alfa;
      ctx.beginPath();
      ctx.roundRect(x, y, ancho, alto, alto / 2);
      ctx.fillStyle = conAlfa(t.roles.card.relleno, 0.96);
      ctx.fill();
      ctx.lineWidth = 1;
      ctx.strokeStyle = t.roles.card.trazo.color;
      ctx.stroke();
      ctx.fillStyle = t.acento;
      ctx.beginPath();
      ctx.ellipse(x + 14 + hueco / 2, y + alto / 2, d / 2, d / 2, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = t.tituloTexto;
      ctx.textBaseline = "middle";
      ctx.fillText(a.texto, x + 14 + hueco + 10, y + alto / 2);
      ctx.restore();
    },
  });
}
