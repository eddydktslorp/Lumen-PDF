import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import type { DialogId, PanelId } from '@/types';
import type { Theme } from '@/design/tokens';

export interface ToastItem {
  id: number;
  msg: string;
  kind: 'info' | 'success' | 'error';
}
export interface Recent {
  name: string;
  path: string;
}

interface UiState {
  theme: Theme;
  leftPanel: PanelId | null;
  propsOpen: boolean;
  docInvert: boolean;
  dialog: DialogId | null;
  toasts: ToastItem[];
  recents: Recent[];
  presenting: boolean;
  startPresenting: () => void;
  stopPresenting: () => void;
  setTheme: (t: Theme) => void;
  toggleTheme: () => void;
  setPanel: (p: PanelId | null) => void;
  togglePanel: (p: PanelId) => void;
  toggleProps: () => void;
  toggleInvert: () => void;
  setDialog: (d: DialogId | null) => void;
  toast: (msg: string, kind?: ToastItem['kind']) => void;
  dismissToast: (id: number) => void;
  addRecent: (r: Recent) => void;
}

let toastId = 0;

export const useUi = create<UiState>()(
  persist(
    (set, get) => ({
      theme: 'dark',
      leftPanel: 'thumbnails',
      propsOpen: true,
      docInvert: false,
      dialog: null,
      toasts: [],
      recents: [],
      presenting: false,
      startPresenting: () => {
        // requestFullscreen debe llamarse dentro del gesto del usuario (tecla/clic)
        document.documentElement.requestFullscreen?.().catch(() => undefined);
        set({ presenting: true });
      },
      stopPresenting: () => {
        if (document.fullscreenElement) document.exitFullscreen().catch(() => undefined);
        set({ presenting: false });
      },
      setTheme: (theme) => set({ theme }),
      toggleTheme: () => set({ theme: get().theme === 'dark' ? 'light' : 'dark' }),
      setPanel: (leftPanel) => set({ leftPanel }),
      togglePanel: (p) => set({ leftPanel: get().leftPanel === p ? null : p }),
      toggleProps: () => set({ propsOpen: !get().propsOpen }),
      toggleInvert: () => set({ docInvert: !get().docInvert }),
      setDialog: (dialog) => set({ dialog }),
      toast: (msg, kind = 'info') => {
        const id = ++toastId;
        set({ toasts: [...get().toasts, { id, msg, kind }] });
        setTimeout(() => get().dismissToast(id), kind === 'error' ? 6000 : 3200);
      },
      dismissToast: (id) => set({ toasts: get().toasts.filter((t) => t.id !== id) }),
      addRecent: (r) => set({ recents: [r, ...get().recents.filter((x) => x.path !== r.path)].slice(0, 8) }),
    }),
    {
      name: 'lumen-ui',
      partialize: (s) => ({ theme: s.theme, leftPanel: s.leftPanel, propsOpen: s.propsOpen, docInvert: s.docInvert, recents: s.recents }),
    },
  ),
);
