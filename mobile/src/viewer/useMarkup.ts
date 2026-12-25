import { useEffect } from 'react';
import { nanoid } from 'nanoid';
import { mergeLineRects } from '@/core/geometry';
import { useAnn } from '@/store/annotationStore';
import { useViewer } from '@/store/viewerStore';
import type { Annotation, Rect } from '@/types';

export type MarkupKind = 'highlight' | 'underline' | 'strike';

/** Convierte la selección de texto actual en anotaciones (espacio base, una entrada por página). */
export function markupFromSelection(kind: MarkupKind): boolean {
  const sel = window.getSelection();
  if (!sel || sel.isCollapsed || !sel.rangeCount) return false;
  const clientRects = Array.from(sel.getRangeAt(0).getClientRects());
  const { scale } = useViewer.getState();
  const { style, toolColors } = useAnn.getState();
  const color = toolColors[kind] ?? style.color;
  const opacity = kind === 'highlight' ? 0.4 : 1;
  const created: Annotation[] = [];

  document.querySelectorAll<HTMLElement>('[data-page]').forEach((el) => {
    const pr = el.getBoundingClientRect();
    const rects: Rect[] = [];
    for (const r of clientRects) {
      if (r.width < 1 || r.height < 1 || r.height > pr.height * 0.2) continue; // descarta cajas contenedoras
      const x1 = Math.max(r.left, pr.left);
      const y1 = Math.max(r.top, pr.top);
      const x2 = Math.min(r.right, pr.right);
      const y2 = Math.min(r.bottom, pr.bottom);
      if (x2 - x1 < 1 || y2 - y1 < 1) continue;
      rects.push({ x: (x1 - pr.left) / scale, y: (y1 - pr.top) / scale, w: (x2 - x1) / scale, h: (y2 - y1) / scale });
    }
    if (rects.length) created.push({ id: nanoid(), page: Number(el.dataset.page) - 1, type: kind, color, opacity, rects: mergeLineRects(rects) });
  });

  if (!created.length) return false;
  useAnn.getState().add(created);
  sel.removeAllRanges();
  return true;
}

/**
 * Con una herramienta de marcado activa (Resaltar/Subrayar/Tachar), la selección táctil
 * se convierte en marca cuando el usuario deja de ajustar los tiradores (≈0,7 s sin cambios).
 * Con la herramienta Seleccionar se muestra la barra flotante (SelectionBar) y no se marca nada solo.
 */
export function useMarkupFromSelection() {
  useEffect(() => {
    let timer = 0;
    const onChange = () => {
      window.clearTimeout(timer);
      const tool = useAnn.getState().tool;
      if (tool !== 'highlight' && tool !== 'underline' && tool !== 'strike') return;
      const sel = window.getSelection();
      if (!sel || sel.isCollapsed) return;
      timer = window.setTimeout(() => markupFromSelection(tool), 700);
    };
    document.addEventListener('selectionchange', onChange);
    return () => {
      document.removeEventListener('selectionchange', onChange);
      window.clearTimeout(timer);
    };
  }, []);
}
