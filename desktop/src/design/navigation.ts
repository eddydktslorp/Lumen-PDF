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
  { id: 'select', label: 'Seleccionar', icon: 'select', key: 'V', group: 'navegar', hint: 'Selecciona texto y anotaciones' },
  { id: 'hand', label: 'Mano', icon: 'hand', key: 'H', group: 'navegar', hint: 'Arrastra para desplazarte' },
  { id: 'highlight', label: 'Resaltar', icon: 'highlight', key: '1', group: 'marcar', hint: 'Selecciona texto para resaltarlo' },
  { id: 'underline', label: 'Subrayar', icon: 'underline', key: '2', group: 'marcar', hint: 'Selecciona texto para subrayarlo' },
  { id: 'strike', label: 'Tachar', icon: 'strike', key: '3', group: 'marcar', hint: 'Selecciona texto para tacharlo' },
  { id: 'ink', label: 'Lápiz', icon: 'pen', key: 'P', group: 'dibujar', hint: 'Dibuja a mano alzada' },
  { id: 'rect', label: 'Rectángulo', icon: 'rect', key: 'R', group: 'dibujar', hint: 'Arrastra para dibujar un rectángulo' },
  { id: 'ellipse', label: 'Elipse', icon: 'ellipse', key: 'O', group: 'dibujar', hint: 'Arrastra para dibujar una elipse' },
  { id: 'arrow', label: 'Flecha', icon: 'arrow', key: 'A', group: 'dibujar', hint: 'Arrastra para dibujar una flecha' },
  { id: 'text', label: 'Texto', icon: 'text', key: 'T', group: 'insertar', hint: 'Haz clic para escribir texto' },
  { id: 'note', label: 'Nota', icon: 'note', key: 'N', group: 'insertar', hint: 'Haz clic para añadir una nota' },
  { id: 'signature', label: 'Firma', icon: 'signature', key: 'S', group: 'insertar', hint: 'Haz clic para colocar tu firma' },
  { id: 'eraser', label: 'Borrador', icon: 'eraser', key: 'E', group: 'insertar', hint: 'Haz clic sobre una anotación para borrarla' },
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

/** Menús de la barra superior: ids de comandos ('-' = separador). */
export const MENUS: { id: string; label: string; items: string[] }[] = [
  { id: 'file', label: 'Archivo', items: ['file.open', 'file.save', 'file.saveAs', '-', 'file.print', '-', 'file.close'] },
  { id: 'edit', label: 'Editar', items: ['edit.undo', 'edit.redo', '-', 'edit.delete', 'edit.signature', '-', 'search.focus'] },
  {
    id: 'view',
    label: 'Vista',
    items: ['view.present', '-', 'view.zoomIn', 'view.zoomOut', 'view.fitWidth', 'view.fitPage', 'view.actualSize', '-', 'view.invert', 'view.theme', '-', 'view.sidebar', 'view.props'],
  },
  {
    id: 'pages',
    label: 'Páginas',
    items: [
      'nav.first', 'nav.prev', 'nav.next', 'nav.last', 'nav.goto', '-',
      'pages.rotateCW', 'pages.rotateCCW', 'pages.insertBlank', 'pages.delete', '-',
      'pages.extract', 'pages.merge', 'pages.split',
    ],
  },
  { id: 'help', label: 'Ayuda', items: ['ui.palette', 'ui.shortcuts', '-', 'app.defaultApp'] },
];

export const ZOOM_PRESETS = [0.25, 0.5, 0.75, 1, 1.25, 1.5, 2, 3, 4];
