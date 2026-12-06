import type { Json, JsonObjeto } from "./json";


export const TIPOS_ELEMENTO = [
  "shape", "text", "frame", "table", "code", "embed", "image", "ink", "connector",
] as const;
export type TipoElemento = (typeof TIPOS_ELEMENTO)[number];

export interface CamposComunes {
  id: string;
  type: string;
  x: number;
  y: number;
  width: number;
  height: number;
  rotation: number;
  zIndex: number;
  opacity: number;
  locked: boolean;
  version: number;
  createdAt: number;
  updatedAt: number;
  groupId?: string;
  link?: string;
  openOnClick?: boolean;
  origin?: JsonObjeto;
  trazo?: JsonObjeto;
}

export type Elemento = Partial<CamposComunes> & JsonObjeto;

export interface ColorObjeto {
  explicit?: boolean;
  fill?: string;
  stroke?: string;
  text?: string;
  highlight?: string;
}

export interface Trazo {
  explicit?: boolean;
  style?: "solid" | "dashed" | "dotted" | string;
  width?: number;
  radius?: number;
}

export interface EstiloTexto {
  family: string;
  weight: number;
  size: number;
  lineHeight?: number;
  letterSpacing?: number;
  italic?: true;
  underline?: true;
  strike?: true;
}

export interface ParteTexto {
  kind: "title" | "caption" | "chip" | "item" | string;
  text: string;
  lines: string[];
  x: number;
  y: number;
  width: number;
  height: number;
  style: EstiloTexto;
}

export interface Camara {
  x: number;
  y: number;
  zoom: number;
}

export interface Documento extends JsonObjeto {
  schemaVersion: number;
  elements: Json[];
}

export interface Envoltorio extends JsonObjeto {
  format: "sfmap";
  version: number;
  kind: "canvas" | "template" | string;
  name: string;
  document: Documento;
}
