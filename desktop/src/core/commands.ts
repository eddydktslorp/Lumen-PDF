import type { IconName } from '@/design/icons';
import { PANELS, TOOLS } from '@/design/navigation';
import { useDoc } from '@/store/documentStore';
import { useAnn } from '@/store/annotationStore';
import { useViewer } from '@/store/viewerStore';
import { useUi } from '@/store/uiStore';
import * as session from './session';

/* ==========================================================================
   REGISTRO DE COMANDOS
   Cada acción de la app existe UNA vez aquí con id, etiqueta, icono y atajo.
   Menús, barra de herramientas, paleta, tooltips, atajos y la hoja de
   atajos leen de este registro → nombres y atajos nunca se desincronizan.
   ========================================================================== */

export interface Command {
  id: string;
  label: string;
  group: string;
  icon?: IconName;
  /** "Ctrl+S", "Alt+1", "V"… Varias alternativas separadas por "|" */
  shortcut?: string;
  hidden?: boolean;
  enabled?: () => boolean;
  run: () => void | Promise<void>;
}

const doc = () => useDoc.getState();
const ann = () => useAnn.getState();
const view = () => useViewer.getState();
const ui = () => useUi.getState();
const hasDoc = () => !!doc().pdf;
const fire = (name: string) => window.dispatchEvent(new Event(name));

const toolCommands: Command[] = TOOLS.map((t) => ({
  id: `tool.${t.id}`,
  label: t.label,
  group: 'Herramientas',
  icon: t.icon,
  shortcut: t.key,
  enabled: hasDoc,
  run: () => ann().setTool(t.id),
}));

const panelCommands: Command[] = PANELS.map((p) => ({
  id: `panel.${p.id}`,
  label: p.label,
  group: 'Paneles',
  icon: p.icon,
  shortcut: p.shortcut,
  enabled: hasDoc,
  run: () => ui().togglePanel(p.id),
}));

export const COMMANDS: Command[] = [
  /* Archivo */
  { id: 'file.open', label: 'Abrir…', group: 'Archivo', icon: 'open', shortcut: 'Ctrl+O', run: session.openFromPicker },
  { id: 'file.save', label: 'Guardar', group: 'Archivo', icon: 'save', shortcut: 'Ctrl+S', enabled: hasDoc, run: () => void session.saveDocument(false) },
  { id: 'file.saveAs', label: 'Guardar como…', group: 'Archivo', icon: 'download', shortcut: 'Ctrl+Shift+S', enabled: hasDoc, run: () => void session.saveDocument(true) },
  { id: 'file.print', label: 'Imprimir…', group: 'Archivo', icon: 'print', shortcut: 'Ctrl+P', enabled: hasDoc, run: () => session.printDocument() },
  { id: 'file.close', label: 'Cerrar documento', group: 'Archivo', icon: 'close', shortcut: 'Ctrl+W', enabled: hasDoc, run: session.closeDocument },

  /* Edición */
  {
    id: 'edit.undo',
    label: 'Deshacer',
    group: 'Edición',
    icon: 'undo',
    shortcut: 'Ctrl+Z',
    enabled: () => hasDoc() && (ann().past.length > 0 || doc().history.length > 0),
    run: async () => {
      if (!ann().undo()) await doc().undoBytes();
    },
  },
  {
    id: 'edit.redo',
    label: 'Rehacer',
    group: 'Edición',
    icon: 'redo',
    shortcut: 'Ctrl+Shift+Z|Ctrl+Y',
    enabled: () => hasDoc() && (ann().future.length > 0 || doc().future.length > 0),
    run: async () => {
      if (!ann().redo()) await doc().redoBytes();
    },
  },
  {
    id: 'edit.delete',
    label: 'Eliminar anotación',
    group: 'Edición',
    icon: 'trash',
    shortcut: 'Delete|Backspace',
    enabled: () => !!ann().selectedId,
    run: () => {
      const id = ann().selectedId;
      if (id) ann().remove(id);
    },
  },
  { id: 'edit.signature', label: 'Crear firma…', group: 'Edición', icon: 'signature', enabled: hasDoc, run: () => ui().setDialog('signature') },
  {
    id: 'edit.escape',
    label: 'Cancelar / volver a Seleccionar',
    group: 'Edición',
    shortcut: 'Esc',
    hidden: true,
    run: () => {
      ann().select(null);
      if (ann().tool !== 'select') ann().setTool('select');
      window.getSelection()?.removeAllRanges();
    },
  },

  /* Vista */
  { id: 'view.zoomIn', label: 'Acercar', group: 'Vista', icon: 'zoomIn', shortcut: 'Ctrl+Plus', enabled: hasDoc, run: () => view().zoomIn() },
  { id: 'view.zoomOut', label: 'Alejar', group: 'Vista', icon: 'zoomOut', shortcut: 'Ctrl+Minus', enabled: hasDoc, run: () => view().zoomOut() },
  { id: 'view.fitWidth', label: 'Ajustar al ancho', group: 'Vista', icon: 'fitWidth', shortcut: 'Ctrl+1', enabled: hasDoc, run: () => view().setFit('width') },
  { id: 'view.fitPage', label: 'Ajustar a la página', group: 'Vista', icon: 'fitPage', shortcut: 'Ctrl+2', enabled: hasDoc, run: () => view().setFit('page') },
  { id: 'view.actualSize', label: 'Tamaño real (100 %)', group: 'Vista', icon: 'actualSize', shortcut: 'Ctrl+0', enabled: hasDoc, run: () => view().setScale(1) },
  { id: 'view.present', label: 'Presentar (pantalla completa)', group: 'Vista', icon: 'present', shortcut: 'F5', enabled: hasDoc, run: () => ui().startPresenting() },
  { id: 'view.invert', label: 'Modo nocturno del documento', group: 'Vista', icon: 'invert', shortcut: 'Alt+D', enabled: hasDoc, run: () => ui().toggleInvert() },
  { id: 'view.theme', label: 'Cambiar tema claro/oscuro', group: 'Vista', icon: 'moon', shortcut: 'Ctrl+Shift+L', run: () => ui().toggleTheme() },
  { id: 'view.sidebar', label: 'Mostrar/ocultar panel lateral', group: 'Vista', icon: 'sidebarLeft', shortcut: 'Ctrl+B', enabled: hasDoc, run: () => ui().setPanel(ui().leftPanel ? null : 'thumbnails') },
  { id: 'view.props', label: 'Mostrar/ocultar propiedades', group: 'Vista', icon: 'sidebarRight', shortcut: 'Ctrl+J', enabled: hasDoc, run: () => ui().toggleProps() },

  /* Navegación */
  { id: 'nav.prev', label: 'Página anterior', group: 'Navegación', icon: 'chevronLeft', shortcut: 'Ctrl+Left', enabled: hasDoc, run: () => view().goTo(view().page - 1) },
  { id: 'nav.next', label: 'Página siguiente', group: 'Navegación', icon: 'chevronRight', shortcut: 'Ctrl+Right', enabled: hasDoc, run: () => view().goTo(view().page + 1) },
  { id: 'nav.first', label: 'Primera página', group: 'Navegación', shortcut: 'Home', enabled: hasDoc, run: () => view().goTo(1) },
  { id: 'nav.last', label: 'Última página', group: 'Navegación', shortcut: 'End', enabled: hasDoc, run: () => view().goTo(doc().numPages) },
  { id: 'nav.goto', label: 'Ir a la página…', group: 'Navegación', shortcut: 'Ctrl+G', enabled: hasDoc, run: () => fire('lumen:focus-page') },
  {
    id: 'search.focus',
    label: 'Buscar en el documento',
    group: 'Navegación',
    icon: 'search',
    shortcut: 'Ctrl+F',
    enabled: hasDoc,
    run: () => {
      ui().setPanel('search');
      setTimeout(() => fire('lumen:focus-search'), 60);
    },
  },
  { id: 'search.next', label: 'Siguiente resultado', group: 'Navegación', shortcut: 'F3', enabled: () => view().hits.length > 0, run: () => view().stepHit(1) },
  { id: 'search.prev', label: 'Resultado anterior', group: 'Navegación', shortcut: 'Shift+F3', enabled: () => view().hits.length > 0, run: () => view().stepHit(-1) },

  /* Páginas */
  { id: 'pages.rotateCW', label: 'Rotar a la derecha', group: 'Páginas', icon: 'rotateCw', shortcut: 'Ctrl+]', enabled: hasDoc, run: () => void session.rotatePages(90) },
  { id: 'pages.rotateCCW', label: 'Rotar a la izquierda', group: 'Páginas', icon: 'rotateCcw', shortcut: 'Ctrl+[', enabled: hasDoc, run: () => void session.rotatePages(-90) },
  { id: 'pages.insertBlank', label: 'Insertar página en blanco', group: 'Páginas', icon: 'plus', shortcut: 'Ctrl+Shift+N', enabled: hasDoc, run: session.insertBlankPage },
  { id: 'pages.delete', label: 'Eliminar páginas', group: 'Páginas', icon: 'trash', shortcut: 'Ctrl+Shift+Delete', enabled: hasDoc, run: session.deleteSelectedPages },
  { id: 'pages.extract', label: 'Extraer páginas a un archivo…', group: 'Páginas', icon: 'copy', enabled: hasDoc, run: session.extractSelectedPages },
  { id: 'pages.merge', label: 'Combinar con otros PDF…', group: 'Páginas', icon: 'merge', enabled: hasDoc, run: session.mergeFiles },
  { id: 'pages.split', label: 'Dividir documento…', group: 'Páginas', icon: 'split', enabled: hasDoc, run: () => ui().setDialog('split') },

  ...toolCommands,
  ...panelCommands,

  /* Interfaz */
  { id: 'ui.palette', label: 'Paleta de comandos', group: 'Interfaz', icon: 'command', shortcut: 'Ctrl+K|Ctrl+Shift+P', run: () => ui().setDialog('palette') },
  {
    id: 'app.defaultApp',
    label: 'Establecer como visor de PDF predeterminado…',
    group: 'Interfaz',
    icon: 'shield',
    enabled: () => window.lumen?.platform === 'win32',
    run: () => ui().setDialog('defaultApp'),
  },
  { id: 'ui.shortcuts', label: 'Atajos de teclado', group: 'Interfaz', icon: 'keyboard', shortcut: 'F1', run: () => ui().setDialog('shortcuts') },
];

const byId = new Map(COMMANDS.map((c) => [c.id, c]));

export const getCommand = (id: string) => byId.get(id);
export const isEnabled = (c: Command) => (c.enabled ? c.enabled() : true);
export const shortcutFor = (id: string) => byId.get(id)?.shortcut;

export function runCommand(id: string) {
  const c = byId.get(id);
  if (c && isEnabled(c)) void c.run();
}
