import type { KeyboardEvent as ReactKeyboardEvent } from 'react';

const isMac = typeof navigator !== 'undefined' && /Mac|iPhone|iPad/.test(navigator.platform);

const NAMES: Record<string, string> = {
  ' ': 'Space',
  ArrowLeft: 'Left',
  ArrowRight: 'Right',
  ArrowUp: 'Up',
  ArrowDown: 'Down',
  Escape: 'Esc',
  '+': 'Plus',
  '=': 'Plus',
  '-': 'Minus',
  _: 'Minus',
};

/** Convierte un evento de teclado en "Ctrl+Shift+S", "Alt+1", "V", "F3"… */
export function normalizeEvent(e: KeyboardEvent | ReactKeyboardEvent): string | null {
  if (['Control', 'Shift', 'Alt', 'Meta'].includes(e.key)) return null;
  let key = NAMES[e.key] ?? (e.key.length === 1 ? e.key.toUpperCase() : e.key);
  // Con Alt en algunos teclados la tecla cambia de carácter: usar el código físico para dígitos/letras
  if (e.altKey && /^(Digit|Key)/.test(e.code)) key = e.code.replace(/^(Digit|Key)/, '');
  const parts: string[] = [];
  if (e.ctrlKey || e.metaKey) parts.push('Ctrl');
  if (e.altKey) parts.push('Alt');
  const shiftIrrelevant = key === 'Plus' || key === 'Minus';
  if (e.shiftKey && !shiftIrrelevant) parts.push('Shift');
  parts.push(key);
  return parts.join('+');
}

const LABELS: Record<string, string> = {
  Ctrl: isMac ? '⌘' : 'Ctrl',
  Alt: isMac ? '⌥' : 'Alt',
  Shift: isMac ? '⇧' : 'Shift',
  Plus: '+',
  Minus: '−',
  Left: '←',
  Right: '→',
  Up: '↑',
  Down: '↓',
};

/** "Ctrl+Shift+S" → "Ctrl + Shift + S" (o ⌘⇧S en macOS). Usa solo la primera alternativa. */
export function formatShortcut(shortcut: string): string {
  const first = shortcut.split('|')[0];
  return first
    .split('+')
    .map((p) => LABELS[p] ?? p)
    .join(isMac ? '' : ' + ');
}

/** Atajos con Ctrl que sí funcionan mientras se escribe en un campo */
export const ALLOWED_IN_INPUTS = new Set(['Ctrl+S', 'Ctrl+O', 'Ctrl+K', 'Ctrl+P', 'Ctrl+F', 'Ctrl+G', 'Ctrl+Shift+S', 'Esc']);

export function isEditableTarget(t: EventTarget | null): boolean {
  const el = t as HTMLElement | null;
  if (!el || !el.tagName) return false;
  return el.tagName === 'INPUT' || el.tagName === 'TEXTAREA' || el.tagName === 'SELECT' || el.isContentEditable;
}
