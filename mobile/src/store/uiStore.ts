import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import type { AppMode, DialogId, PanelId } from '@/types';
import type { Theme } from '@/design/tokens';

export interface ToastItem {
  id: number;
  msg: string;
  kind: 'info' | 'success' | 'error';
}
interface UiState {
  theme: Theme;
  /** Hoja inferior abierta (null = ninguna). Un solo valor → un solo lugar para el botón Atrás */
  dialog: DialogId | null;
  mode: AppMode;
  /** Modo inmersivo: oculta barras al tocar la página */
  chromeHidden: boolean;
  docInvert: boolean;
  toasts: ToastItem[];
  presenting: boolean;
  startPresenting: () => void;
  stopPresenting: () => void;
  setTheme: (t: Theme) => void;
  toggleTheme: () => void;
  setMode: (m: AppMode) => void;
  toggleChrome: () => void;
  showChrome: () => void;
  setDialog: (d: DialogId | null) => void;
  /** Compatibilidad con los comandos de escritorio: abrir/cerrar panel = abrir/cerrar hoja */
  setPanel: (p: PanelId | null) => void;
  togglePanel: (p: PanelId) => void;
  toggleInvert: () => void;
  toast: (msg: string, kind?: ToastItem['kind']) => void;
  dismissToast: (id: number) => void;
}

let toastId = 0;

export const useUi = create<UiState>()(
  persist(
    (set, get) => ({
      theme: 'dark',
      dialog: null,
      mode: 'read',
      chromeHidden: false,
      docInvert: false,
      toasts: [],
      presenting: false,
      startPresenting: () => {
        document.documentElement.requestFullscreen?.().catch(() => undefined);
        set({ presenting: true, dialog: null });
      },
      stopPresenting: () => {
        if (document.fullscreenElement) document.exitFullscreen().catch(() => undefined);
        set({ presenting: false });
      },
      setTheme: (theme) => set({ theme }),
      toggleTheme: () => set({ theme: get().theme === 'dark' ? 'light' : 'dark' }),
      setMode: (mode) => set({ mode, chromeHidden: false }),
      toggleChrome: () => set({ chromeHidden: !get().chromeHidden }),
      showChrome: () => set({ chromeHidden: false }),
      setDialog: (dialog) => set({ dialog }),
      setPanel: (p) => set({ dialog: p }),
      togglePanel: (p) => set({ dialog: get().dialog === p ? null : p }),
      toggleInvert: () => set({ docInvert: !get().docInvert }),
      toast: (msg, kind = 'info') => {
        const id = ++toastId;
        set({ toasts: [...get().toasts, { id, msg, kind }].slice(-3) });
        setTimeout(() => get().dismissToast(id), kind === 'error' ? 5000 : 2600);
      },
      dismissToast: (id) => set({ toasts: get().toasts.filter((t) => t.id !== id) }),
    }),
    {
      name: 'lumen-ui-m',
      partialize: (s) => ({ theme: s.theme, docInvert: s.docInvert }),
    },
  ),
);
