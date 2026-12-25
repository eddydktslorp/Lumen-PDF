import { create } from 'zustand';
import { loadPdf } from '@/core/pdfjs';
import type { PageSize, PDFDocumentProxy } from '@/types';

export interface PasswordRequest {
  bytes: Uint8Array;
  name: string;
  path: string | null;
  wrong: boolean;
}

interface DocState {
  fileName: string | null;
  filePath: string | null;
  bytes: Uint8Array | null;
  pdf: PDFDocumentProxy | null;
  numPages: number;
  pageSizes: PageSize[];
  /** Se incrementa cada vez que cambian los bytes: las páginas se vuelven a dibujar */
  version: number;
  dirty: boolean;
  password: string | null;
  passwordRequest: PasswordRequest | null;
  history: Uint8Array[];
  future: Uint8Array[];
  loading: boolean;
  error: string | null;
  open: (bytes: Uint8Array, name: string, path?: string | null, password?: string) => Promise<void>;
  replaceBytes: (bytes: Uint8Array) => Promise<void>;
  undoBytes: () => Promise<boolean>;
  redoBytes: () => Promise<boolean>;
  markSaved: (path: string | null, name: string) => void;
  cancelPassword: () => void;
  close: () => void;
}

/**
 * Carga RÁPIDA: solo se lee la página 1 y se asume ese tamaño para todas, de modo que el
 * documento se muestra al instante (antes se leían TODAS las páginas antes de mostrar nada).
 * Los tamaños reales se completan en segundo plano por lotes (ver hydrateSizes).
 */
async function mount(bytes: Uint8Array, password?: string) {
  const pdf = await loadPdf(bytes, password);
  const p1 = await pdf.getPage(1);
  const v = p1.getViewport({ scale: 1 });
  const first: PageSize = { w: v.width, h: v.height };
  return { pdf, first, numPages: pdf.numPages, pageSizes: new Array<PageSize>(pdf.numPages).fill(first) };
}

const BATCH = 8;
const HYDRATE_DELAY = 700;
let hydrateToken = 0;

function hydrateSizes(pdf: PDFDocumentProxy, first: PageSize) {
  const n = pdf.numPages;
  if (n < 2) return;
  const token = ++hydrateToken;
  // No competir con el render de las primeras páginas: los tamaños se completan después
  // en lotes pequeños y cedidos, solo para documentos con páginas de tamaño distinto.
  window.setTimeout(() => {
    void (async () => {
      const sizes = new Array<PageSize>(n).fill(first);
      for (let i = 1; i < n; i += BATCH) {
        if (token !== hydrateToken || useDoc.getState().pdf !== pdf) return;
        const end = Math.min(n, i + BATCH);
        try {
          const pages = await Promise.all(Array.from({ length: end - i }, (_, k) => pdf.getPage(i + k + 1)));
          let changed = false;
          pages.forEach((p, k) => {
            const v = p.getViewport({ scale: 1 });
            const s = { w: v.width, h: v.height };
            if (s.w !== first.w || s.h !== first.h) changed = true;
            sizes[i + k] = s;
          });
          // Solo se notifica a la UI si alguna página difiere de la primera.
          if (changed && useDoc.getState().pdf === pdf) useDoc.setState({ pageSizes: [...sizes] });
        } catch {
          return;
        }
        await new Promise((resolve) => window.setTimeout(resolve, 16));
      }
    })();
  }, HYDRATE_DELAY);
}

const HISTORY_LIMIT = 10;

export const useDoc = create<DocState>((set, get) => ({
  fileName: null,
  filePath: null,
  bytes: null,
  pdf: null,
  numPages: 0,
  pageSizes: [],
  version: 0,
  dirty: false,
  password: null,
  passwordRequest: null,
  history: [],
  future: [],
  loading: false,
  error: null,

  open: async (bytes, name, path = null, password) => {
    set({ loading: true, error: null });
    try {
      const m = await mount(bytes, password);
      const old = get().pdf;
      set({
        fileName: name,
        filePath: path,
        bytes,
        pdf: m.pdf,
        numPages: m.numPages,
        pageSizes: m.pageSizes,
        version: get().version + 1,
        dirty: false,
        password: password ?? null,
        passwordRequest: null,
        history: [],
        future: [],
        loading: false,
      });
      old?.destroy();
      hydrateSizes(m.pdf, m.first);
    } catch (e) {
      const err = e as { name?: string; code?: number; message?: string };
      if (err.name === 'PasswordException') {
        set({ loading: false, passwordRequest: { bytes, name, path, wrong: err.code === 2 } });
      } else {
        set({ loading: false, error: err.message ?? 'No se pudo abrir el PDF' });
      }
    }
  },

  replaceBytes: async (bytes) => {
    const d = get();
    const m = await mount(bytes, d.password ?? undefined);
    const old = d.pdf;
    set({
      bytes,
      pdf: m.pdf,
      numPages: m.numPages,
      pageSizes: m.pageSizes,
      version: d.version + 1,
      dirty: true,
      history: d.bytes ? [...d.history, d.bytes].slice(-HISTORY_LIMIT) : d.history,
      future: [],
    });
    old?.destroy();
    hydrateSizes(m.pdf, m.first);
  },

  undoBytes: async () => {
    const d = get();
    const prev = d.history[d.history.length - 1];
    if (!prev || !d.bytes) return false;
    const m = await mount(prev, d.password ?? undefined);
    const old = d.pdf;
    set({
      bytes: prev,
      pdf: m.pdf,
      numPages: m.numPages,
      pageSizes: m.pageSizes,
      version: d.version + 1,
      dirty: true,
      history: d.history.slice(0, -1),
      future: [...d.future, d.bytes],
    });
    old?.destroy();
    hydrateSizes(m.pdf, m.first);
    return true;
  },

  redoBytes: async () => {
    const d = get();
    const next = d.future[d.future.length - 1];
    if (!next || !d.bytes) return false;
    const m = await mount(next, d.password ?? undefined);
    const old = d.pdf;
    set({
      bytes: next,
      pdf: m.pdf,
      numPages: m.numPages,
      pageSizes: m.pageSizes,
      version: d.version + 1,
      dirty: true,
      history: [...d.history, d.bytes].slice(-HISTORY_LIMIT),
      future: d.future.slice(0, -1),
    });
    old?.destroy();
    hydrateSizes(m.pdf, m.first);
    return true;
  },

  markSaved: (path, name) => set({ filePath: path, fileName: name, dirty: false }),
  cancelPassword: () => set({ passwordRequest: null }),

  close: () => {
    hydrateToken++;
    get().pdf?.destroy();
    set({
      fileName: null,
      filePath: null,
      bytes: null,
      pdf: null,
      numPages: 0,
      pageSizes: [],
      dirty: false,
      password: null,
      history: [],
      future: [],
      error: null,
    });
  },
}));
