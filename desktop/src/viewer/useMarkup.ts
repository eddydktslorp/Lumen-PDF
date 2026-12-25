import { useEffect } from 'react';
import { nanoid } from 'nanoid';
import { mergeLineRects } from '@/core/geometry';
import { useAnn } from '@/store/annotationStore';
import { useViewer } from '@/store/viewerStore';
import type { Annotation, Rect } from '@/types';

/**
 * Resaltar / subrayar / tachar: al soltar el ratón con una de estas herramientas,
 * convierte la selección de texto del navegador en rectángulos por página (espacio base).
 */
export function useMarkupFromSelection() {
  useEffect(() => {
    const onUp = () => {
      const tool = useAnn.getState().tool;
      if (tool !== 'highlight' && tool !== 'underline' && tool !== 'strike') return;
      setTimeout(() => {
        const sel = window.getSelection();
        if (!sel || sel.isCollapsed || !sel.rangeCount) return;
        const clientRects = Array.from(sel.getRangeAt(0).getClientRects());
        const { scale } = useViewer.getState();
        const { style } = useAnn.getState();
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
          if (rects.length) {
            created.push({ id: nanoid(), page: Number(el.dataset.page) - 1, type: tool, color: style.color, opacity: style.opacity, rects: mergeLineRects(rects) });
          }
        });

        if (created.length) useAnn.getState().add(created);
        sel.removeAllRanges();
      }, 0);
    };
    document.addEventListener('mouseup', onUp);
    return () => document.removeEventListener('mouseup', onUp);
  }, []);
}
