import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { useDoc } from '@/store/documentStore';
import { useViewer } from '@/store/viewerStore';
import { useAnn } from '@/store/annotationStore';
import { PAGE } from '@/design/tokens';
import { PageView } from './PageView';
import { useMarkupFromSelection } from './useMarkup';

/** Contenedor con scroll continuo: zoom, ajuste, página actual, herramienta Mano */
export function ViewerPane() {
  const numPages = useDoc((s) => s.numPages);
  const sizes = useDoc((s) => s.pageSizes);
  const scale = useViewer((s) => s.scale);
  const fit = useViewer((s) => s.fit);
  const page = useViewer((s) => s.page);
  const nonce = useViewer((s) => s.scrollNonce);
  const tool = useAnn((s) => s.tool);

  const [root, setRoot] = useState<HTMLDivElement | null>(null);
  const inner = useRef<HTMLDivElement>(null);
  const last = useRef({ top: 0, height: 1 });
  const pan = useRef<{ x: number; y: number; l: number; t: number } | null>(null);

  useMarkupFromSelection();

  /* Ajuste automático (ancho / página completa) */
  useLayoutEffect(() => {
    if (!root || fit === 'custom' || !sizes.length) return;
    const apply = () => {
      const cur = useViewer.getState().page;
      const p = sizes[Math.min(cur, sizes.length) - 1] ?? sizes[0];
      const w = root.clientWidth - PAGE.padding * 2;
      const h = root.clientHeight - PAGE.padding * 2;
      const s = fit === 'width' ? w / p.w : Math.min(w / p.w, h / p.h);
      if (s > 0 && Number.isFinite(s)) useViewer.getState().setFitScale(s);
    };
    apply();
    const ro = new ResizeObserver(apply);
    ro.observe(root);
    return () => ro.disconnect();
  }, [root, fit, sizes, fit === 'page' ? page : 0]);

  /* Al cambiar el zoom, conserva la posición relativa del scroll */
  useLayoutEffect(() => {
    if (!root) return;
    const { top, height } = last.current;
    if (height > 1) root.scrollTop = (top / height) * root.scrollHeight;
    last.current = { top: root.scrollTop, height: root.scrollHeight };
  }, [scale, root]);

  /* Página actual según el scroll */
  useEffect(() => {
    if (!root) return;
    let raf = 0;
    const onScroll = () => {
      last.current = { top: root.scrollTop, height: root.scrollHeight };
      if (raf) return;
      raf = requestAnimationFrame(() => {
        raf = 0;
        const kids = inner.current?.children;
        if (!kids) return;
        const threshold = root.scrollTop + root.clientHeight * 0.35;
        let cur = 1;
        for (let i = 0; i < kids.length; i++) {
          if ((kids[i] as HTMLElement).offsetTop <= threshold) cur = i + 1;
          else break;
        }
        useViewer.getState().setPageFromScroll(cur);
      });
    };
    root.addEventListener('scroll', onScroll, { passive: true });
    return () => {
      root.removeEventListener('scroll', onScroll);
      cancelAnimationFrame(raf);
    };
  }, [root]);

  /* Peticiones de desplazamiento (ir a página / resultado de búsqueda) */
  useEffect(() => {
    if (!root || !inner.current) return;
    const st = useViewer.getState();
    const el = inner.current.children[st.page - 1] as HTMLElement | undefined;
    if (!el) return;
    root.scrollTop = el.offsetTop + (st.scrollY ? Math.max(0, st.scrollY * st.scale - 120) : -PAGE.padding / 2);
  }, [nonce, root]);

  /* Ctrl + rueda = zoom */
  useEffect(() => {
    if (!root) return;
    const onWheel = (e: WheelEvent) => {
      if (!(e.ctrlKey || e.metaKey)) return;
      e.preventDefault();
      const v = useViewer.getState();
      v.setScale(v.scale * Math.exp(-e.deltaY * 0.002));
    };
    root.addEventListener('wheel', onWheel, { passive: false });
    return () => root.removeEventListener('wheel', onWheel);
  }, [root]);

  /* Herramienta Mano: arrastrar para desplazar */
  const hand = tool === 'hand';
  const onPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!hand || !root) return;
    root.setPointerCapture(e.pointerId);
    pan.current = { x: e.clientX, y: e.clientY, l: root.scrollLeft, t: root.scrollTop };
  };
  const onPointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const p = pan.current;
    if (!p || !root) return;
    root.scrollLeft = p.l - (e.clientX - p.x);
    root.scrollTop = p.t - (e.clientY - p.y);
  };

  return (
    <div
      ref={setRoot}
      className="relative flex-1 overflow-auto bg-canvas"
      style={{ cursor: hand ? (pan.current ? 'grabbing' : 'grab') : undefined }}
      onPointerDown={onPointerDown}
      onPointerMove={onPointerMove}
      onPointerUp={() => (pan.current = null)}
      onPointerCancel={() => (pan.current = null)}
    >
      <div ref={inner} className="relative mx-auto flex w-max min-w-full flex-col items-center" style={{ gap: PAGE.gap, padding: PAGE.padding }}>
        {Array.from({ length: numPages }, (_, i) => (
          <PageView key={i} index={i} root={root} />
        ))}
      </div>
    </div>
  );
}
