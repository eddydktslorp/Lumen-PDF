import type { PDFDocumentProxy } from 'pdfjs-dist';

export type { PDFDocumentProxy };

export type Pt = [number, number];
export interface Rect {
  x: number;
  y: number;
  w: number;
  h: number;
}

export type ToolId =
  | 'select'
  | 'hand'
  | 'highlight'
  | 'underline'
  | 'strike'
  | 'ink'
  | 'rect'
  | 'ellipse'
  | 'arrow'
  | 'text'
  | 'note'
  | 'signature'
  | 'eraser';

export type PanelId = 'thumbnails' | 'outline' | 'search' | 'annotations' | 'forms';
/** Todo lo que se abre como hoja inferior: los 5 paneles + ajustes, menú, ir a página, firma, imprimir… */
export type DialogId = PanelId | 'style' | 'more' | 'goto' | 'signature' | 'split' | 'print' | 'info' | 'tools' | 'settings';
export type AppMode = 'read' | 'edit';
export type FitMode = 'width' | 'page' | 'custom';

/**
 * Las anotaciones viven en "espacio base": unidades PDF (1 unidad = 1 px a zoom 100 %),
 * origen arriba-izquierda de la página tal como se muestra (ya con /Rotate aplicado).
 * `page` es índice base 0.
 */
interface Base {
  id: string;
  page: number;
  color: string;
}
export interface MarkupAnn extends Base {
  type: 'highlight' | 'underline' | 'strike';
  rects: Rect[];
  opacity: number;
}
export interface InkAnn extends Base {
  type: 'ink';
  width: number;
  strokes: Pt[][];
  opacity: number;
}
export interface TextAnn extends Base {
  type: 'text';
  rect: Rect;
  text: string;
  size: number;
}
export interface ShapeAnn extends Base {
  type: 'rect' | 'ellipse';
  rect: Rect;
  width: number;
  fill: boolean;
  opacity: number;
}
export interface ArrowAnn extends Base {
  type: 'arrow';
  from: Pt;
  to: Pt;
  width: number;
}
export interface NoteAnn extends Base {
  type: 'note';
  pos: Pt;
  text: string;
}
export interface SignatureAnn extends Base {
  type: 'signature';
  rect: Rect;
  dataUrl: string;
}
export type Annotation = MarkupAnn | InkAnn | TextAnn | ShapeAnn | ArrowAnn | NoteAnn | SignatureAnn;

export interface AnnotationStyle {
  color: string;
  width: number;
  opacity: number;
  fontSize: number;
  fill: boolean;
}

export interface PageSize {
  w: number;
  h: number;
}

export interface SearchHit {
  page: number;
  rects: Rect[];
  snippet: string;
}
