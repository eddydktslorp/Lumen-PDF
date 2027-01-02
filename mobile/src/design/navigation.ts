import type { IconName } from './icons';
import type { PanelId, ToolId } from '@/types';

/* ==========================================================================
   MAPA DE NAVEGACIÓN — única fuente de verdad
   Herramientas, paneles y menús se declaran AQUÍ. Barra de herramientas,
   rail lateral, menús, paleta de comandos, atajos y barra de estado leen de
   este archivo (vía core/commands.ts), por eso siempre dicen lo mismo.
   ========================================================================== */

export type ToolGroup = 'navegar' | 'marcar' | 'dibujar' | 'insertar';
export const TOOL_GROUPS: ToolGroup[] = ['navegar', 'marcar', 'dibujar', 'insertar'];

export interface ToolDef {
  id: ToolId;
  label: string;
  icon: IconName;
  key?: string;
  group: ToolGroup;
  hint: string;
}

export const TOOLS: ToolDef[] = [
  { id: 'select', label: 'Seleccionar', icon: 'select', key: 'V', group: 'navegar', hint: 'Toca una anotación o mantén pulsado el texto para seleccionarlo' },
  { id: 'highlight', label: 'Resaltar', icon: 'highlight', key: '1', group: 'marcar', hint: 'Selecciona texto para resaltarlo' },
  { id: 'underline', label: 'Subrayar', icon: 'underline', key: '2', group: 'marcar', hint: 'Selecciona texto para subrayarlo' },
  { id: 'strike', label: 'Tachar', icon: 'strike', key: '3', group: 'marcar', hint: 'Selecciona texto para tacharlo' },
  { id: 'ink', label: 'Lápiz', icon: 'pen', key: 'P', group: 'dibujar', hint: 'Dibuja a mano alzada' },
  { id: 'rect', label: 'Rectángulo', icon: 'rect', key: 'R', group: 'dibujar', hint: 'Arrastra el dedo para dibujar un rectángulo' },
  { id: 'ellipse', label: 'Elipse', icon: 'ellipse', key: 'O', group: 'dibujar', hint: 'Arrastra el dedo para dibujar una elipse' },
  { id: 'arrow', label: 'Flecha', icon: 'arrow', key: 'A', group: 'dibujar', hint: 'Arrastra el dedo para dibujar una flecha' },
  { id: 'text', label: 'Texto', icon: 'text', key: 'T', group: 'insertar', hint: 'Toca para escribir texto' },
  { id: 'note', label: 'Nota', icon: 'note', key: 'N', group: 'insertar', hint: 'Toca para añadir una nota' },
  { id: 'signature', label: 'Firma', icon: 'signature', key: 'S', group: 'insertar', hint: 'Toca para colocar tu firma' },
  { id: 'eraser', label: 'Borrador', icon: 'eraser', key: 'E', group: 'insertar', hint: 'Toca una anotación para borrarla' },
];

export const toolById = (id: ToolId) => TOOLS.find((t) => t.id === id)!;

export interface PanelDef {
  id: PanelId;
  label: string;
  icon: IconName;
  shortcut: string;
}

export const PANELS: PanelDef[] = [
  { id: 'thumbnails', label: 'Miniaturas', icon: 'grid', shortcut: 'Alt+1' },
  { id: 'outline', label: 'Marcadores', icon: 'list', shortcut: 'Alt+2' },
  { id: 'search', label: 'Buscar', icon: 'search', shortcut: 'Alt+3' },
  { id: 'annotations', label: 'Anotaciones', icon: 'comment', shortcut: 'Alt+4' },
  { id: 'forms', label: 'Formularios', icon: 'form', shortcut: 'Alt+5' },
];

export const panelById = (id: PanelId) => PANELS.find((p) => p.id === id)!;

/* --------------------------------------------------------------------------
   MÓVIL
   Barra inferior (4 destinos) + menú "Más" (hoja). Todo son ids de comandos
   o de hojas, así el menú, la barra y la paleta nunca se contradicen.
   -------------------------------------------------------------------------- */

export type BottomTab = 'read' | 'edit' | 'pages' | 'search';
export const BOTTOM_TABS: { id: BottomTab; label: string; icon: IconName }[] = [
  { id: 'read', label: 'Leer', icon: 'file' },
  { id: 'edit', label: 'Anotar', icon: 'pen' },
  { id: 'pages', label: 'Páginas', icon: 'grid' },
  { id: 'search', label: 'Buscar', icon: 'search' },
];

/** Hojas que muestran un panel de escritorio reutilizado */
export const SHEET_TITLES: Record<string, string> = {
  thumbnails: 'Páginas',
  outline: 'Marcadores',
  search: 'Buscar',
  annotations: 'Anotaciones',
  forms: 'Formularios',
  style: 'Estilo',
  more: 'Más opciones',
  goto: 'Ir a la página',
  signature: 'Crear firma',
  split: 'Dividir documento',
  print: 'Imprimir',
  info: 'Propiedades',
  tools: 'Herramientas',
  settings: 'Ajustes y soporte',
};

/** Menú "Más": secciones con ids de comando ('sheet:xxx' abre una hoja) */
export const MORE_SECTIONS: { title: string; items: string[] }[] = [
  { title: 'Documento', items: ['file.open', 'file.save', 'file.print', 'sheet:info', 'file.close'] },
  { title: 'Vista', items: ['view.present', 'view.fitWidth', 'view.fitPage', 'view.actualSize', 'view.invert', 'view.theme'] },
  { title: 'Navegar', items: ['sheet:goto', 'sheet:outline', 'sheet:annotations', 'sheet:forms'] },
  { title: 'Páginas', items: ['pages.rotateCW', 'pages.rotateCCW', 'pages.insertBlank', 'pages.delete', 'pages.extract', 'pages.merge', 'pages.split'] },
  { title: 'Lumen', items: ['sheet:settings'] },
];

/** Hojas accesibles desde "Más" que no son comandos */
export const SHEET_ENTRIES: Record<string, { label: string; icon: IconName; dialog: string }> = {
  'sheet:info': { label: 'Propiedades del documento', icon: 'info', dialog: 'info' },
  'sheet:goto': { label: 'Ir a la página…', icon: 'chevronRight', dialog: 'goto' },
  'sheet:outline': { label: 'Marcadores', icon: 'list', dialog: 'outline' },
  'sheet:annotations': { label: 'Anotaciones', icon: 'comment', dialog: 'annotations' },
  'sheet:forms': { label: 'Formularios', icon: 'form', dialog: 'forms' },
  'sheet:settings': { label: 'Ajustes y soporte', icon: 'settings', dialog: 'settings' },
};

export const ZOOM_PRESETS = [0.5, 0.75, 1, 1.25, 1.5, 2, 3, 4];
