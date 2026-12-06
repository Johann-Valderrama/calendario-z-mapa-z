import type { DateKit } from "./datekit";

export type HabitEstado = "hecho" | "fallado";

export interface Habito {
  clave: string;
  nombre: string;
  detalle: string;
  estrella: boolean;
}

export interface Paso {
  id: string;
  hora: string;
  titulo: string;
  detalle: string;
}

export const plegar = (s: string): string => s.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase();

const tiene = (t: string, ...ks: string[]): boolean => ks.some((k) => t.includes(k));

export function claveDeBloque(titulo: string): string | null {
  const t = plegar(titulo);
  if (tiene(t, "despertar")) return "despertar";
  if (tiene(t, "deep work", "bloque", "profundo", "enfoque")) return "profundo";
  if (tiene(t, "nsdr", "siesta", "descanso")) return "descanso";
  if (tiene(t, "gym", "entren", "pesas", "correr", "nata")) return "entrenar";
  if (tiene(t, "cierre", "nocturna")) return "cierre";
  return null;
}

export const pasosDespertar: readonly Paso[] = [
  { id: "despertar.mover", hora: "6:00–6:10", titulo: "Mover el cuerpo", detalle: "Diez minutos, lo que sea. El objetivo es no volver a la cama." },
  { id: "despertar.agua", hora: "6:10–6:20", titulo: "Agua", detalle: "Antes que el café y antes que la pantalla." },
  { id: "despertar.luz", hora: "6:20–6:30", titulo: "Luz", detalle: "Salir o asomarse. Es lo que le pone hora al reloj interno." },
];

export function splitDelDia(dia: Date, kit: DateKit): string {
  switch (kit.componentes(dia).weekday) {
    case 2: case 5: return "Tren inferior";
    case 3: case 6: return "Espalda · bíceps";
    case 4: case 7: return "Pecho · hombro · tríceps";
    default: return "Cardio suave";
  }
}

export const pasosGym = (dia: Date, kit: DateKit): Paso[] => [
  { id: "gym.fuerza", hora: "", titulo: splitDelDia(dia, kit), detalle: "El aparato que esté libre. Lo importante es aparecer." },
  { id: "gym.cierre", hora: "", titulo: "Cierre", detalle: "Estirar y agua. Diez minutos." },
];

export const pasosNatacion: readonly Paso[] = [
  { id: "gym.cardio", hora: "", titulo: "Cardio suave", detalle: "Zona 2: puedes hablar mientras lo haces." },
];

export function pasosDeBloque(titulo: string, dia: Date, kit: DateKit): Paso[] {
  const t = plegar(titulo);
  if (t.includes("despertar")) return [...pasosDespertar];
  if (t.includes("nata") || t.includes("cardio")) return [...pasosNatacion];
  if (t.includes("gym") || t.includes("entren") || t.includes("pesas")) return pasosGym(dia, kit);
  return [];
}

export const todos: readonly Habito[] = [
  { clave: "despertar", nombre: "Despertar a la hora", detalle: "la misma todos los días", estrella: true },
  { clave: "profundo", nombre: "Bloque profundo", detalle: "una sola cosa, en el pico", estrella: true },
  { clave: "cierre", nombre: "Rutina de cierre", detalle: "sin pantallas", estrella: true },
  { clave: "entrenar", nombre: "Entrenar", detalle: "según el split", estrella: false },
  { clave: "descanso", nombre: "Descanso deliberado", detalle: "después de comer", estrella: false },
  { clave: "objetivo_dia", nombre: "Objetivo del día", detalle: "el que escribiste anoche", estrella: false },
];

export const Habitos = { claveDeBloque, pasosDespertar, splitDelDia, pasosGym, pasosNatacion, pasosDeBloque, todos };
