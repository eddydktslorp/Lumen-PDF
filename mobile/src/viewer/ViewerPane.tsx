import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { useDoc } from '@/store/documentStore';
import { useViewer } from '@/store/viewerStore';
import { useAnn } from '@/store/annotationStore';
import { ZOOM, PAGE } from '@/design/tokens';
import { PageView } from './PageView';
import { useMarkupFromSelection } from './useMarkup';

const DRAW = ['ink', 'rect', 'ellipse', 'arrow', 'eraser'];

interface ZoomAnchor {
  x: number;
  y: number;
  viewX: number;
  viewY: number;
  ratio: number;
}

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
  /** Punto del contenido que debe quedar bajo los dedos después de cambiar el zoom. */
  const pendingAnchor = useRef<ZoomAnchor | null>(null);
  /** Evita que el click sintetizado tras un pellizco active la página. */
  const suppressClickUntil = useRef(0);
  /** Durante el cambio de zoom el scroll provisional no debe cambiar la página actual. */
  const zoomLock = useRef(false);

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

  /* Cambios de zoom sin pellizco: conserva la posición relativa del scroll. */
  useLayoutEffect(() => {
    if (!root || pendingAnchor.current) return;
    const { top, height } = last.current;
    if (height > 1) root.scrollTop = (top / height) * root.scrollHeight;
    last.current = { top: root.scrollTop, height: root.scrollHeight };
  }, [scale, root]);

  /* Página actual según el scroll */
  useEffect(() => {
    if (!root) return;
    let raf = 0;
    const syncPageFromScroll = () => {
      const kids = inner.current?.children;
      if (!kids) return;
      const threshold = root.scrollTop + root.clientHeight * 0.35;
      let cur = 1;
      for (let i = 0; i < kids.length; i++) {
        if ((kids[i] as HTMLElement).offsetTop <= threshold) cur = i + 1;
        else break;
      }
      useViewer.getState().setPageFromScroll(cur);
    };
    const onScroll = () => {
      if (zoomLock.current) return;
      last.current = { top: root.scrollTop, height: root.scrollHeight };
      if (raf) return;
      raf = requestAnimationFrame(() => {
        raf = 0;
        if (zoomLock.current) return;
        syncPageFromScroll();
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
    window.dispatchEvent(new Event('lumen:viewer-settled'));
  }, [nonce, root]);

  /* ------------------------------ Gestos ------------------------------ */
  useEffect(() => {
    if (!root) return;
    const el = inner.current;
    if (!el) return;
    const clamp = (s: number) => Math.min(ZOOM.max, Math.max(ZOOM.min, s));
    const dist = (t: TouchList) => Math.hypot(t[0].clientX - t[1].clientX, t[0].clientY - t[1].clientY);
    const mid = (t: TouchList) => ({ x: (t[0].clientX + t[1].clientX) / 2, y: (t[0].clientY + t[1].clientY) / 2 });
    const now = () => performance.now();

    let pinch: { d0: number; m0: { x: number; y: number }; ox: number; oy: number; s0: number; ratio: number; mx: number; my: number } | null = null;
    let down: { id: number; t: number; x: number; y: number } | null = null;
    let lastTap = { t: 0, x: 0, y: 0 };
    let anchorFrame = 0;
    let anchorWaitStart = 0;

    const clearTap = () => {
      down = null;
      lastTap = { t: 0, x: 0, y: 0 };
    };
    const suppressClick = (ms = 550) => {
      suppressClickUntil.current = Math.max(suppressClickUntil.current, now() + ms);
    };
    const notifySettled = () => window.dispatchEvent(new Event('lumen:viewer-settled'));
    const applyPendingAnchor = () => {
      anchorFrame = 0;
      const anchor = pendingAnchor.current;
      if (!anchor || !inner.current) {
        zoomLock.current = false;
        return;
      }
      // No fijar el scroll hasta que los PageView hayan aplicado la nueva escala.
      // Con documentos grandes o CPU lenta, React puede tardar más de dos frames.
      const sizes = useDoc.getState().pageSizes;
      const targetScale = useViewer.getState().scale;
      const expectedHeight =
        PAGE.padding * 2 +
        sizes.reduce((total, pageSize) => total + pageSize.h * targetScale, 0) +
        PAGE.gap * Math.max(0, sizes.length - 1);
      const layoutReady = Math.abs(inner.current.scrollHeight - expectedHeight) <= 2;
      if (!layoutReady && now() - anchorWaitStart < 2000) {
        anchorFrame = requestAnimationFrame(applyPendingAnchor);
        return;
      }
      pendingAnchor.current = null;
      void root.scrollHeight;
      root.scrollLeft = inner.current.offsetLeft + anchor.x * anchor.ratio - anchor.viewX;
      root.scrollTop = inner.current.offsetTop + anchor.y * anchor.ratio - anchor.viewY;
      last.current = { top: root.scrollTop, height: root.scrollHeight };
      zoomLock.current = false;
      // Recalcular la página en el siguiente frame, con el layout ya asentado.
      root.dispatchEvent(new Event('scroll'));
      notifySettled();
    };

    /** Cambia la escala y deja el ancla para aplicarla cuando React actualice el DOM. */
    const zoomAt = (newScale: number, from: { ox: number; oy: number }, screen: { x: number; y: number }): boolean => {
      const old = useViewer.getState().scale;
      const target = clamp(newScale);
      const ratio = target / old;
      el.style.transform = '';
      el.style.willChange = '';
      if (Math.abs(ratio - 1) < 0.001) return false;
      zoomLock.current = true;
      anchorWaitStart = now();
      const rr = root.getBoundingClientRect();
      pendingAnchor.current = {
        x: from.ox,
        y: from.oy,
        viewX: screen.x - rr.left,
        viewY: screen.y - rr.top,
        ratio,
      };
      useViewer.getState().setScale(target);
      // El estado de la escala llega primero al visor y después a cada PageView. Se aplica
      // el ancla en cuanto el DOM confirma el tamaño nuevo de las páginas.
      if (anchorFrame) cancelAnimationFrame(anchorFrame);
      anchorFrame = requestAnimationFrame(applyPendingAnchor);
      return true;
    };

    const startPinch = (touches: TouchList) => {
      // Mientras dure el gesto no se descarga ninguna página: la transformación CSS
      // puede sacarla temporalmente del viewport y no debe perderse su canvas.
      root.dataset.gesture = '1';
      // La transformación también puede alterar el scroll provisional: no cambiar de página.
      zoomLock.current = true;
      window.dispatchEvent(new Event('lumen:cancel-draw'));
      window.getSelection()?.removeAllRanges();
      const m = mid(touches);
      const ir = el.getBoundingClientRect();
      pinch = { d0: dist(touches), m0: m, ox: m.x - ir.left, oy: m.y - ir.top, s0: useViewer.getState().scale, ratio: 1, mx: m.x, my: m.y };
      el.style.transformOrigin = `${pinch.ox}px ${pinch.oy}px`;
      el.style.willChange = 'transform';
    };

    const cancelPinch = () => {
      pinch = null;
      delete root.dataset.gesture;
      zoomLock.current = false;
      el.style.transform = '';
      el.style.willChange = '';
      last.current = { top: root.scrollTop, height: root.scrollHeight };
      root.dispatchEvent(new Event('scroll'));
      requestAnimationFrame(notifySettled);
    };

    const finishPinch = (cancelled: boolean) => {
      const p = pinch;
      if (!p) return;
      pinch = null;
      delete root.dataset.gesture;
      suppressClick();
      el.style.willChange = '';
      if (cancelled) {
        el.style.transform = '';
        el.style.transformOrigin = '';
        zoomLock.current = false;
        last.current = { top: root.scrollTop, height: root.scrollHeight };
        root.dispatchEvent(new Event('scroll'));
        requestAnimationFrame(notifySettled);
        return;
      }
      if (Math.abs(p.ratio - 1) < 0.03) {
        // Solo desplazamiento con dos dedos.
        el.style.transform = '';
        root.scrollLeft -= p.mx - p.m0.x;
        root.scrollTop -= p.my - p.m0.y;
        zoomLock.current = false;
        last.current = { top: root.scrollTop, height: root.scrollHeight };
        root.dispatchEvent(new Event('scroll'));
        requestAnimationFrame(notifySettled);
        return;
      }
      if (!zoomAt(p.s0 * p.ratio, { ox: p.ox, oy: p.oy }, { x: p.mx, y: p.my })) {
        zoomLock.current = false;
        root.dispatchEvent(new Event('scroll'));
        requestAnimationFrame(notifySettled);
      }
    };

    const onTouchStart = (e: TouchEvent) => {
      if (e.touches.length >= 2) {
        clearTap();
        suppressClick();
        // Un tercer dedo (o un pellizco ya activo) cancela el gesto en lugar de dejar transformaciones a medias.
        if (pinch || e.touches.length !== 2) cancelPinch();
        else startPinch(e.touches);
        return;
      }
      if (pinch || e.touches.length !== 1) return;
      const t = e.touches[0];
      down = { id: t.identifier, t: now(), x: t.clientX, y: t.clientY };
    };

    const onTouchMove = (e: TouchEvent) => {
      if (pinch) {
        // Mientras quede un dedo del pellizco no se permite que el scroll nativo empiece a moverse.
        if (e.cancelable) e.preventDefault();
        if (e.touches.length !== 2) return;
        const m = mid(e.touches);
        const s = clamp(pinch.s0 * (dist(e.touches) / pinch.d0));
        pinch.ratio = s / pinch.s0;
        pinch.mx = m.x;
        pinch.my = m.y;
        el.style.transform = `translate(${m.x - pinch.m0.x}px, ${m.y - pinch.m0.y}px) scale(${pinch.ratio})`;
        return;
      }
      if (!down || e.touches.length !== 1) return;
      const t = e.touches[0];
      if (t.identifier !== down.id || Math.hypot(t.clientX - down.x, t.clientY - down.y) > 10) clearTap();
    };

    const onTouchEnd = (e: TouchEvent, cancelled = false) => {
      if (pinch) {
        if (cancelled) {
          finishPinch(true);
        } else if (e.touches.length === 0) {
          // Se espera a que se levanten todos los dedos: así el dedo restante no inicia un scroll.
          finishPinch(false);
        }
        return;
      }
      if (cancelled) {
        clearTap();
        return;
      }
      if (e.touches.length > 0) {
        down = null;
        return;
      }
      const d = down;
      down = null;
      if (!d || e.changedTouches.length !== 1) return;
      const t = Array.from(e.changedTouches).find((touch) => touch.identifier === d.id) ?? e.changedTouches[0];
      const ts = now();
      if (ts - d.t > 250 || Math.hypot(t.clientX - d.x, t.clientY - d.y) > 12) return;

      /* Doble toque */
      const prev = lastTap;
      lastTap = { t: ts, x: t.clientX, y: t.clientY };
      if (ts - prev.t > 320 || Math.hypot(t.clientX - prev.x, t.clientY - prev.y) > 40) return;
      lastTap = { t: 0, x: 0, y: 0 };
      if (DRAW.includes(useAnn.getState().tool) || useAnn.getState().editingId) return;
      const sel = window.getSelection();
      if (sel && !sel.isCollapsed) return;
      const v = useViewer.getState();
      if (v.fit === 'width') {
        const ir = el.getBoundingClientRect();
        zoomAt(v.scale * 2.2, { ox: t.clientX - ir.left, oy: t.clientY - ir.top }, { x: t.clientX, y: t.clientY });
      } else v.setFit('width');
    };

    const onTouchCancel = (e: TouchEvent) => onTouchEnd(e, true);

    /* Ctrl + rueda (vista previa en escritorio) */
    const onWheel = (e: WheelEvent) => {
      if (!(e.ctrlKey || e.metaKey)) return;
      e.preventDefault();
      const v = useViewer.getState();
      const ir = el.getBoundingClientRect();
      zoomAt(v.scale * Math.exp(-e.deltaY * 0.002), { ox: e.clientX - ir.left, oy: e.clientY - ir.top }, { x: e.clientX, y: e.clientY });
    };

    root.addEventListener('touchstart', onTouchStart, { passive: true });
    root.addEventListener('touchmove', onTouchMove, { passive: false });
    root.addEventListener('touchend', onTouchEnd, { passive: true });
    root.addEventListener('touchcancel', onTouchCancel, { passive: true });
    root.addEventListener('wheel', onWheel, { passive: false });
    return () => {
      delete root.dataset.gesture;
      if (anchorFrame) cancelAnimationFrame(anchorFrame);
      root.removeEventListener('touchstart', onTouchStart);
      root.removeEventListener('touchmove', onTouchMove);
      root.removeEventListener('touchend', onTouchEnd);
      root.removeEventListener('touchcancel', onTouchCancel);
      root.removeEventListener('wheel', onWheel);
    };
  }, [root]);

  return (
    <div
        ref={setRoot}
        className="viewer-scroll relative flex-1 overflow-auto bg-canvas"
        style={{ touchAction: 'pan-x pan-y', overflowAnchor: 'none' }}
      data-drawing={DRAW.includes(tool) ? 'true' : undefined}
    >
      <div ref={inner} className="relative mx-auto flex w-max min-w-full flex-col items-center" style={{ gap: PAGE.gap, padding: PAGE.padding, overflowAnchor: 'none' }}>
        {Array.from({ length: numPages }, (_, i) => (
          <PageView key={i} index={i} root={root} suppressClickUntil={suppressClickUntil} />
        ))}
      </div>
    </div>
  );
}
