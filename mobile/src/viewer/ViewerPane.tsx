import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { useDoc } from '@/store/documentStore';
import { useViewer } from '@/store/viewerStore';
import { useAnn } from '@/store/annotationStore';
import { ZOOM, PAGE } from '@/design/tokens';
import { PageView } from './PageView';
import { useMarkupFromSelection } from './useMarkup';

const DRAW = ['ink', 'rect', 'ellipse', 'arrow', 'eraser'];

/**
 * Visor táctil con desplazamiento continuo.
 *  · 1 dedo: desplazar (nativo) o dibujar si hay herramienta de dibujo
 *  · 2 dedos: pellizco para zoom (con el punto focal bajo los dedos) + desplazamiento
 *  · doble toque: alterna ajustar al ancho ↔ acercar
 * Durante el pellizco solo se aplica una transformación CSS (fluido, sin repintar el PDF);
 * al soltar se confirma la escala real y pdf.js vuelve a dibujar nítido.
 */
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
    const ro = new ResizeObserver(() => {
      // el teclado virtual solo cambia el alto: no re-ajustar "ancho" por eso
      apply();
    });
    ro.observe(root);
    return () => ro.disconnect();
  }, [root, fit, sizes, fit === 'page' ? page : 0]);

  /* Al cambiar el zoom, conserva la posición relativa del scroll (los gestos la refinan después) */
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

  /* ------------------------------ Gestos ------------------------------ */
  useEffect(() => {
    if (!root) return;
    const el = inner.current!;
    const clamp = (s: number) => Math.min(ZOOM.max, Math.max(ZOOM.min, s));
    const dist = (t: TouchList) => Math.hypot(t[0].clientX - t[1].clientX, t[0].clientY - t[1].clientY);
    const mid = (t: TouchList) => ({ x: (t[0].clientX + t[1].clientX) / 2, y: (t[0].clientY + t[1].clientY) / 2 });

    /** Cambia la escala dejando el punto (cx, cy) de la pantalla donde estaba */
    const zoomAt = (newScale: number, from: { ox: number; oy: number }, screen: { x: number; y: number }) => {
      const old = useViewer.getState().scale;
      const target = clamp(newScale);
      const r = target / old;
      useViewer.getState().setScale(target); // update sincrónico: el DOM ya tiene el nuevo tamaño
      el.style.transform = '';
      const rr = root.getBoundingClientRect();
      root.scrollLeft = el.offsetLeft + from.ox * r - (screen.x - rr.left);
      root.scrollTop = el.offsetTop + from.oy * r - (screen.y - rr.top);
      last.current = { top: root.scrollTop, height: root.scrollHeight };
    };

    let pinch: { d0: number; m0: { x: number; y: number }; ox: number; oy: number; s0: number; ratio: number; mx: number; my: number } | null = null;

    const start = (e: TouchEvent) => {
      if (e.touches.length !== 2) return;
      window.dispatchEvent(new Event('lumen:cancel-draw'));
      window.getSelection()?.removeAllRanges();
      const m = mid(e.touches);
      const ir = el.getBoundingClientRect();
      pinch = { d0: dist(e.touches), m0: m, ox: m.x - ir.left, oy: m.y - ir.top, s0: useViewer.getState().scale, ratio: 1, mx: m.x, my: m.y };
      el.style.transformOrigin = `${pinch.ox}px ${pinch.oy}px`;
      el.style.willChange = 'transform';
    };

    const moveT = (e: TouchEvent) => {
      if (!pinch || e.touches.length < 2) return;
      e.preventDefault();
      const m = mid(e.touches);
      const raw = dist(e.touches) / pinch.d0;
      const s = clamp(pinch.s0 * raw);
      pinch.ratio = s / pinch.s0;
      pinch.mx = m.x;
      pinch.my = m.y;
      el.style.transform = `translate(${m.x - pinch.m0.x}px, ${m.y - pinch.m0.y}px) scale(${pinch.ratio})`;
    };

    const end = (e: TouchEvent) => {
      if (!pinch || e.touches.length >= 2) return;
      const p = pinch;
      pinch = null;
      el.style.willChange = '';
      if (Math.abs(p.ratio - 1) < 0.03) {
        // Solo desplazamiento con dos dedos
        el.style.transform = '';
        root.scrollLeft -= p.mx - p.m0.x;
        root.scrollTop -= p.my - p.m0.y;
        return;
      }
      zoomAt(p.s0 * p.ratio, { ox: p.ox, oy: p.oy }, { x: p.mx, y: p.my });
    };

    /* Doble toque */
    let lastTap = { t: 0, x: 0, y: 0 };
    let down: { t: number; x: number; y: number } | null = null;
    const tapStart = (e: TouchEvent) => {
      down = e.touches.length === 1 ? { t: Date.now(), x: e.touches[0].clientX, y: e.touches[0].clientY } : null;
    };
    const tapEnd = (e: TouchEvent) => {
      const d = down;
      down = null;
      if (!d || e.changedTouches.length !== 1) return;
      const t = e.changedTouches[0];
      const now = Date.now();
      if (now - d.t > 250 || Math.hypot(t.clientX - d.x, t.clientY - d.y) > 12) return;
      const prev = lastTap;
      lastTap = { t: now, x: t.clientX, y: t.clientY };
      if (now - prev.t > 320 || Math.hypot(t.clientX - prev.x, t.clientY - prev.y) > 40) return;
      lastTap = { t: 0, x: 0, y: 0 };
      if (DRAW.includes(useAnn.getState().tool) || useAnn.getState().editingId) return;
      const sel = window.getSelection();
      if (sel && !sel.isCollapsed) return;
      const v = useViewer.getState();
      if (v.fit === 'width') {
        const ir = el.getBoundingClientRect();
        zoomAt(v.scale * 2.2, { ox: t.clientX - ir.left, oy: t.clientY - ir.top }, { x: t.clientX, y: t.clientY });
      } else {
        v.setFit('width');
      }
    };

    /* Ctrl + rueda (vista previa en escritorio) */
    const onWheel = (e: WheelEvent) => {
      if (!(e.ctrlKey || e.metaKey)) return;
      e.preventDefault();
      const v = useViewer.getState();
      const ir = el.getBoundingClientRect();
      zoomAt(v.scale * Math.exp(-e.deltaY * 0.002), { ox: e.clientX - ir.left, oy: e.clientY - ir.top }, { x: e.clientX, y: e.clientY });
    };

    root.addEventListener('touchstart', start, { passive: true });
    root.addEventListener('touchmove', moveT, { passive: false });
    root.addEventListener('touchend', end, { passive: true });
    root.addEventListener('touchcancel', end, { passive: true });
    root.addEventListener('touchstart', tapStart, { passive: true });
    root.addEventListener('touchend', tapEnd, { passive: true });
    root.addEventListener('wheel', onWheel, { passive: false });
    return () => {
      root.removeEventListener('touchstart', start);
      root.removeEventListener('touchmove', moveT);
      root.removeEventListener('touchend', end);
      root.removeEventListener('touchcancel', end);
      root.removeEventListener('touchstart', tapStart);
      root.removeEventListener('touchend', tapEnd);
      root.removeEventListener('wheel', onWheel);
    };
  }, [root]);

  return (
    <div ref={setRoot} className="viewer-scroll relative flex-1 overflow-auto bg-canvas" data-drawing={DRAW.includes(tool) ? 'true' : undefined}>
      <div ref={inner} className="relative mx-auto flex w-max min-w-full flex-col items-center" style={{ gap: PAGE.gap, padding: PAGE.padding }}>
        {Array.from({ length: numPages }, (_, i) => (
          <PageView key={i} index={i} root={root} />
        ))}
      </div>
    </div>
  );
}
