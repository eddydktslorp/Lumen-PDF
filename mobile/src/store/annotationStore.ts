import { create } from 'zustand';
import type { Annotation, AnnotationStyle, ToolId } from '@/types';
import { useUi } from './uiStore';

const HISTORY_LIMIT = 100;
const SIG_KEY = 'lumen-signature';

function loadSignature(): PendingSignature | null {
  try {
    const raw = localStorage.getItem(SIG_KEY);
    return raw ? (JSON.parse(raw) as PendingSignature) : null;
  } catch {
    return null;
  }
}
function saveSignature(s: PendingSignature | null) {
  try {
    if (s) localStorage.setItem(SIG_KEY, JSON.stringify(s));
    else localStorage.removeItem(SIG_KEY);
  } catch {
    /* sin almacenamiento: la firma solo vive en memoria */
  }
}

/** Cada herramienta recuerda su último color */
const DEFAULT_TOOL_COLORS: Partial<Record<ToolId, string>> = {
  highlight: '#ffd84d',
  underline: '#ff4d4d',
  strike: '#ff4d4d',
  ink: '#5aa9ff',
  rect: '#ff4d4d',
  ellipse: '#ff4d4d',
  arrow: '#ff4d4d',
  text: '#111111',
  note: '#ffd84d',
  signature: '#111111',
};

export interface PendingSignature {
  dataUrl: string;
  w: number;
  h: number;
}

type Patch = Record<string, unknown> | ((a: Annotation) => Annotation);

interface AnnState {
  items: Annotation[];
  past: Annotation[][];
  future: Annotation[][];
  selectedId: string | null;
  editingId: string | null;
  freshId: string | null;
  tool: ToolId;
  style: AnnotationStyle;
  toolColors: Partial<Record<ToolId, string>>;
  pendingSignature: PendingSignature | null;
  setTool: (t: ToolId) => void;
  setStyle: (p: Partial<AnnotationStyle>) => void;
  add: (a: Annotation | Annotation[], silent?: boolean) => void;
  update: (id: string, patch: Patch, silent?: boolean) => void;
  remove: (id: string) => void;
  snapshot: () => void;
  select: (id: string | null) => void;
  startEditing: (id: string, fresh?: boolean) => void;
  finishEditing: (id: string) => void;
  setPendingSignature: (s: PendingSignature | null) => void;
  undo: () => boolean;
  redo: () => boolean;
  reset: () => void;
}

function applyStyle(a: Annotation, p: Partial<AnnotationStyle>): Annotation {
  const n = { ...a } as Record<string, unknown> & Annotation;
  if (p.color !== undefined) n.color = p.color;
  if (p.width !== undefined && 'width' in n) (n as { width: number }).width = p.width;
  if (p.opacity !== undefined && 'opacity' in n) (n as { opacity: number }).opacity = p.opacity;
  if (p.fontSize !== undefined && n.type === 'text') n.size = p.fontSize;
  if (p.fill !== undefined && (n.type === 'rect' || n.type === 'ellipse')) n.fill = p.fill;
  return n;
}

export const useAnn = create<AnnState>((set, get) => ({
  items: [],
  past: [],
  future: [],
  selectedId: null,
  editingId: null,
  freshId: null,
  tool: 'select',
  style: { color: '#ffd84d', width: 3, opacity: 1, fontSize: 16, fill: false },
  toolColors: DEFAULT_TOOL_COLORS,
  pendingSignature: loadSignature(),

  setTool: (tool) => {
    const s = get();
    const color = s.toolColors[tool];
    const opacity = tool === 'highlight' ? 0.4 : tool === 'underline' || tool === 'strike' ? 1 : s.style.opacity;
    set({
      tool,
      selectedId: tool === 'select' ? s.selectedId : null,
      style: { ...s.style, color: color ?? s.style.color, opacity: tool === 'select' ? s.style.opacity : opacity },
    });
    // Sin firma guardada, al elegir la herramienta se abre directamente el diálogo para crearla
    if (tool === 'signature' && !s.pendingSignature) useUi.getState().setDialog('signature');
  },

  setStyle: (p) => {
    const s = get();
    const style = { ...s.style, ...p };
    const toolColors = p.color && s.tool !== 'select' ? { ...s.toolColors, [s.tool]: p.color } : s.toolColors;
    set({ style, toolColors });
    if (s.selectedId) s.update(s.selectedId, (a) => applyStyle(a, p), p.color !== undefined || p.fill !== undefined ? false : true);
  },

  add: (a, silent = false) => {
    const list = Array.isArray(a) ? a : [a];
    set((s) => ({
      items: [...s.items, ...list],
      ...(silent ? {} : { past: [...s.past, s.items].slice(-HISTORY_LIMIT), future: [] }),
    }));
  },

  update: (id, patch, silent = false) =>
    set((s) => {
      const items = s.items.map((a) => (a.id === id ? (typeof patch === 'function' ? patch(a) : ({ ...a, ...patch } as Annotation)) : a));
      return silent ? { items } : { items, past: [...s.past, s.items].slice(-HISTORY_LIMIT), future: [] };
    }),

  remove: (id) =>
    set((s) => ({
      items: s.items.filter((a) => a.id !== id),
      past: [...s.past, s.items].slice(-HISTORY_LIMIT),
      future: [],
      selectedId: s.selectedId === id ? null : s.selectedId,
      editingId: s.editingId === id ? null : s.editingId,
    })),

  snapshot: () => set((s) => ({ past: [...s.past, s.items].slice(-HISTORY_LIMIT), future: [] })),

  select: (id) => {
    const a = id ? get().items.find((x) => x.id === id) : undefined;
    if (!a) {
      set({ selectedId: null });
      return;
    }
    const style = { ...get().style, color: a.color };
    if ('width' in a) style.width = a.width;
    if ('opacity' in a) style.opacity = a.opacity;
    if (a.type === 'text') style.fontSize = a.size;
    if (a.type === 'rect' || a.type === 'ellipse') style.fill = a.fill;
    set({ selectedId: id, style });
  },

  startEditing: (id, fresh = false) => {
    if (!fresh) get().snapshot();
    set({ editingId: id, selectedId: id, freshId: fresh ? id : null });
  },

  finishEditing: (id) => {
    const s = get();
    const a = s.items.find((i) => i.id === id);
    if (!a) {
      set({ editingId: null });
      return;
    }
    const empty = (a.type === 'text' || a.type === 'note') && !a.text.trim();
    if (empty) {
      set({ items: s.items.filter((i) => i.id !== id), editingId: null, selectedId: null, freshId: null });
      return;
    }
    if (s.freshId === id) {
      set({ past: [...s.past, s.items.filter((i) => i.id !== id)].slice(-HISTORY_LIMIT), future: [], freshId: null });
    }
    set({ editingId: null });
  },

  setPendingSignature: (pendingSignature) => {
    saveSignature(pendingSignature);
    set({ pendingSignature });
  },

  undo: () => {
    const s = get();
    const prev = s.past[s.past.length - 1];
    if (!prev) return false;
    set({ items: prev, past: s.past.slice(0, -1), future: [...s.future, s.items], selectedId: null, editingId: null });
    return true;
  },

  redo: () => {
    const s = get();
    const next = s.future[s.future.length - 1];
    if (!next) return false;
    set({ items: next, future: s.future.slice(0, -1), past: [...s.past, s.items], selectedId: null, editingId: null });
    return true;
  },

  reset: () => set({ items: [], past: [], future: [], selectedId: null, editingId: null, freshId: null }),
}));
