import { create } from 'zustand';
import { useDoc } from './documentStore';
import { ZOOM } from '@/design/tokens';
import { ZOOM_PRESETS } from '@/design/navigation';
import type { FitMode, SearchHit } from '@/types';

interface ViewerState {
  page: number; // 1-based
  scale: number;
  fit: FitMode;
  /** Cada incremento pide al visor desplazarse a (page, scrollY) */
  scrollNonce: number;
  scrollY: number;
  selectedPages: number[]; // índices 0-based seleccionados en miniaturas
  query: string;
  caseSensitive: boolean;
  wholeWord: boolean;
  hits: SearchHit[];
  active: number;
  searching: boolean;
  goTo: (page: number, y?: number) => void;
  setPageFromScroll: (page: number) => void;
  setScale: (s: number) => void;
  setFitScale: (s: number) => void;
  setFit: (f: FitMode) => void;
  zoomIn: () => void;
  zoomOut: () => void;
  setSelectedPages: (p: number[]) => void;
  setSearch: (p: Partial<Pick<ViewerState, 'query' | 'caseSensitive' | 'wholeWord' | 'hits' | 'active' | 'searching'>>) => void;
  stepHit: (delta: number) => void;
  reset: () => void;
}

const clampScale = (s: number) => Math.min(ZOOM.max, Math.max(ZOOM.min, s));

export const useViewer = create<ViewerState>((set, get) => ({
  page: 1,
  scale: 1,
  fit: 'width',
  scrollNonce: 0,
  scrollY: 0,
  selectedPages: [],
  query: '',
  caseSensitive: false,
  wholeWord: false,
  hits: [],
  active: 0,
  searching: false,

  goTo: (page, y = 0) => {
    const n = useDoc.getState().numPages;
    if (!n) return;
    set({ page: Math.min(n, Math.max(1, Math.round(page))), scrollY: y, scrollNonce: get().scrollNonce + 1 });
  },
  setPageFromScroll: (page) => {
    if (page !== get().page) set({ page });
  },
  setScale: (s) => set({ scale: clampScale(s), fit: 'custom' }),
  setFitScale: (s) => set({ scale: clampScale(s) }),
  setFit: (fit) => set({ fit }),
  zoomIn: () => {
    const cur = get().scale;
    const next = ZOOM_PRESETS.find((z) => z > cur + 0.001) ?? ZOOM.max;
    set({ scale: clampScale(next), fit: 'custom' });
  },
  zoomOut: () => {
    const cur = get().scale;
    const next = [...ZOOM_PRESETS].reverse().find((z) => z < cur - 0.001) ?? ZOOM.min;
    set({ scale: clampScale(next), fit: 'custom' });
  },
  setSelectedPages: (selectedPages) => set({ selectedPages }),
  setSearch: (p) => set(p),
  stepHit: (delta) => {
    const { hits, active, goTo } = get();
    if (!hits.length) return;
    const n = (active + delta + hits.length) % hits.length;
    set({ active: n });
    goTo(hits[n].page + 1, hits[n].rects[0]?.y ?? 0);
  },
  reset: () =>
    set({ page: 1, scale: 1, fit: 'width', selectedPages: [], hits: [], active: 0, query: '', searching: false, scrollNonce: get().scrollNonce + 1, scrollY: 0 }),
}));
