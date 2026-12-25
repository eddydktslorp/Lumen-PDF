import { useCallback, useEffect, useRef, useState } from 'react';
import { useDoc } from '@/store/documentStore';
import { useViewer } from '@/store/viewerStore';
import { useUi } from '@/store/uiStore';
import { AnnotationShapes } from '@/viewer/AnnotationLayer';
import { IconButton } from '@/ui/Button';
import { isNative, LumenNative } from '@/core/native';

/**
 * Presentación a pantalla completa, pensada para que solo se vea el PDF:
 *  · Android: modo inmersivo real (sin barras del sistema) + giro automático (horizontal si la hoja es apaisada)
 *  · Sin barras fijas. Toca el borde derecho/izquierdo (o desliza) para cambiar de hoja.
 *  · Toca el centro para mostrar los controles; se esconden solos a los 3 s.
 *  · Pellizca para acercar/alejar (hasta 5×), arrastra para moverte y doble toque para acercar o volver.
 *  · Al cambiar de hoja aparece un indicador pequeño que se desvanece.
 */
const HIDE_MS = 3000;
const FLASH_MS = 1300;
const MAX_ZOOM = 5;
const MIN_PINCH = 0.8; // permite "alejar" un poco y al soltar vuelve a ajustar

export function Presentation() {
  const pdf = useDoc((s) => s.pdf);
  const total = useDoc((s) => s.numPages);
  const version = useDoc((s) => s.version);
  const stop = useUi((s) => s.stopPresenting);
  const [page, setPage] = useState(() => useViewer.getState().page);
  const [box, setBox] = useState({ w: window.innerWidth, h: window.innerHeight });
  const [dim, setDim] = useState<{ w: number; h: number; scale: number } | null>(null);
  const [controls, setControls] = useState(false);
  const [flash, setFlash] = useState(false);
  const [hint, setHint] = useState(() => {
    try {
      return !localStorage.getItem('lumen-present-hint');
    } catch {
      return true;
    }
  });
  const wrap = useRef<HTMLDivElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const stage = useRef<HTMLDivElement>(null);
  const zoomPill = useRef<HTMLDivElement>(null);
  const pillTimer = useRef(0);
  /** zoom actual (gesto en curso), desplazamiento y zoom "confirmado" para volver a dibujar nítido */
  const zr = useRef({ z: 1, tx: 0, ty: 0 });
  const [zc, setZc] = useState(1);
  const g = useRef<{
    mode: 'none' | 'single' | 'pinch';
    x0: number; y0: number; tx0: number; ty0: number; t0: number;
    d0: number; z0: number; mx0: number; my0: number;
    moved: boolean; pinched: boolean;
  }>({ mode: 'none', x0: 0, y0: 0, tx0: 0, ty0: 0, t0: 0, d0: 1, z0: 1, mx0: 0, my0: 0, moved: false, pinched: false });
  const lastTap = useRef({ t: 0, x: 0, y: 0 });
  const ctlTimer = useRef(0);
  const flashTimer = useRef(0);
  const first = useRef(true);

  /* Pantalla completa del sistema + orientación */
  useEffect(() => {
    if (!isNative()) return;
    const sz = useDoc.getState().pageSizes[useViewer.getState().page - 1];
    LumenNative.setPresentation({ enabled: true, landscape: !!sz && sz.w > sz.h }).catch(() => undefined);
    return () => void LumenNative.setPresentation({ enabled: false, landscape: false }).catch(() => undefined);
  }, []);

  const showControls = useCallback(() => {
    setControls(true);
    window.clearTimeout(ctlTimer.current);
    ctlTimer.current = window.setTimeout(() => setControls(false), HIDE_MS);
  }, []);
  const hideControls = useCallback(() => {
    window.clearTimeout(ctlTimer.current);
    setControls(false);
  }, []);

  const applyZoom = useCallback(() => {
    const { z, tx, ty } = zr.current;
    if (stage.current) stage.current.style.transform = `translate(${tx}px, ${ty}px) scale(${z})`;
  }, []);
  const clampT = useCallback(() => {
    const z = zr.current.z;
    const mx = Math.max(0, ((dim?.w ?? 0) * z - box.w) / 2);
    const my = Math.max(0, ((dim?.h ?? 0) * z - box.h) / 2);
    zr.current.tx = Math.min(mx, Math.max(-mx, zr.current.tx));
    zr.current.ty = Math.min(my, Math.max(-my, zr.current.ty));
  }, [dim, box]);
  const showPill = useCallback((hold: boolean) => {
    const el = zoomPill.current;
    if (!el) return;
    el.textContent = `${Math.round(zr.current.z * 100)} %`;
    el.style.opacity = '1';
    window.clearTimeout(pillTimer.current);
    if (!hold) pillTimer.current = window.setTimeout(() => (el.style.opacity = '0'), 900);
  }, []);
  const resetZoom = useCallback(() => {
    zr.current = { z: 1, tx: 0, ty: 0 };
    applyZoom();
    setZc(1);
  }, [applyZoom]);

  const step = useCallback(
    (d: number) => {
      resetZoom();
      setPage((p) => Math.min(total, Math.max(1, p + d)));
    },
    [total, resetZoom],
  );
  const exit = useCallback(() => {
    useViewer.getState().goTo(page);
    stop();
  }, [page, stop]);

  /* Indicador breve al cambiar de hoja */
  useEffect(() => {
    if (first.current) {
      first.current = false;
      return;
    }
    setFlash(true);
    window.clearTimeout(flashTimer.current);
    flashTimer.current = window.setTimeout(() => setFlash(false), FLASH_MS);
  }, [page]);

  /* Consejo de uso la primera vez */
  useEffect(() => {
    if (!hint) return;
    try {
      localStorage.setItem('lumen-present-hint', '1');
    } catch {
      /* sin almacenamiento */
    }
    const t = window.setTimeout(() => setHint(false), 3200);
    return () => window.clearTimeout(t);
  }, [hint]);

  useEffect(() => () => {
    window.clearTimeout(ctlTimer.current);
    window.clearTimeout(flashTimer.current);
  }, []);

  /* Tamaño real del área (cambia al girar y al ocultarse las barras del sistema) */
  useEffect(() => {
    const el = wrap.current;
    if (!el) return;
    const measure = () => setBox({ w: el.clientWidth, h: el.clientHeight });
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  useEffect(() => {
    resetZoom();
  }, [box.w, box.h, resetZoom]);

  useEffect(() => {
    if (!pdf || !box.w || !box.h) return;
    let cancelled = false;
    let task: { cancel: () => void } | null = null;
    (async () => {
      try {
        const p = await pdf.getPage(page);
        const v1 = p.getViewport({ scale: 1 });
        const scale = Math.min(box.w / v1.width, box.h / v1.height);
        const vp = p.getViewport({ scale });
        const dpr = Math.min(window.devicePixelRatio || 1, 2.5);
        // al acercar se dibuja con más píxeles (nítido), limitado para no agotar la memoria
        const effZ = Math.max(1, Math.min(zc, 4096 / (vp.width * dpr), 4096 / (vp.height * dpr)));
        const vpR = p.getViewport({ scale: scale * effZ });
        const off = document.createElement('canvas');
        off.width = Math.floor(vpR.width * dpr);
        off.height = Math.floor(vpR.height * dpr);
        const rt = p.render({ canvasContext: off.getContext('2d')!, viewport: vpR, transform: dpr !== 1 ? [dpr, 0, 0, dpr, 0, 0] : undefined });
        task = rt;
        await rt.promise;
        const c = canvas.current;
        if (cancelled || !c) return;
        c.width = off.width;
        c.height = off.height;
        c.getContext('2d')!.drawImage(off, 0, 0);
        setDim({ w: vp.width, h: vp.height, scale });
      } catch {
        /* render cancelado */
      }
    })();
    return () => {
      cancelled = true;
      task?.cancel();
    };
  }, [pdf, version, page, box, zc]);

  const fade = 'transition-opacity duration-slow';

  return (
    <div
      ref={wrap}
      className="fixed inset-0 flex items-center justify-center overflow-hidden bg-black"
      style={{ zIndex: 500, touchAction: 'none' }}
      onTouchStart={(e) => {
        const st = g.current;
        if (e.touches.length >= 2) {
          lastTap.current = { t: 0, x: 0, y: 0 };
          const [a, b] = [e.touches[0], e.touches[1]];
          st.mode = 'pinch';
          st.pinched = true;
          st.d0 = Math.hypot(a.clientX - b.clientX, a.clientY - b.clientY) || 1;
          st.z0 = zr.current.z;
          st.mx0 = (a.clientX + b.clientX) / 2;
          st.my0 = (a.clientY + b.clientY) / 2;
          st.tx0 = zr.current.tx;
          st.ty0 = zr.current.ty;
          hideControls();
          return;
        }
        if (st.mode === 'pinch') return;
        st.mode = 'single';
        st.pinched = false;
        st.moved = false;
        st.x0 = e.touches[0].clientX;
        st.y0 = e.touches[0].clientY;
        st.tx0 = zr.current.tx;
        st.ty0 = zr.current.ty;
        st.t0 = Date.now();
      }}
      onTouchMove={(e) => {
        const st = g.current;
        const cx = box.w / 2;
        const cy = box.h / 2;
        if (st.mode === 'pinch' && e.touches.length >= 2) {
          const [a, b] = [e.touches[0], e.touches[1]];
          const d = Math.hypot(a.clientX - b.clientX, a.clientY - b.clientY);
          const mx = (a.clientX + b.clientX) / 2;
          const my = (a.clientY + b.clientY) / 2;
          const z = Math.min(MAX_ZOOM, Math.max(MIN_PINCH, st.z0 * (d / st.d0)));
          // el punto del documento bajo los dedos se mantiene bajo los dedos
          const px = (st.mx0 - cx - st.tx0) / st.z0;
          const py = (st.my0 - cy - st.ty0) / st.z0;
          zr.current = { z, tx: mx - cx - z * px, ty: my - cy - z * py };
          clampT();
          applyZoom();
          showPill(true);
          return;
        }
        if (st.mode === 'single' && e.touches.length === 1) {
          const dx = e.touches[0].clientX - st.x0;
          const dy = e.touches[0].clientY - st.y0;
          if (Math.abs(dx) > 10 || Math.abs(dy) > 10) {
            st.moved = true;
            lastTap.current = { t: 0, x: 0, y: 0 };
          }
          if (zr.current.z > 1.02) {
            zr.current.tx = st.tx0 + dx;
            zr.current.ty = st.ty0 + dy;
            clampT();
            applyZoom();
          }
        }
      }}
      onTouchEnd={(e) => {
        const st = g.current;
        if (e.touches.length > 0) return; // quedan dedos: se espera a que se levanten todos
        if (st.mode === 'pinch' || st.pinched) {
          st.mode = 'none';
          lastTap.current = { t: 0, x: 0, y: 0 };
          if (zr.current.z < 1.05) resetZoom();
          else {
            clampT();
            applyZoom();
            setZc(zr.current.z);
          }
          showPill(false);
          return;
        }
        st.mode = 'none';
        const t = e.changedTouches[0];
        const dx = t.clientX - st.x0;
        const dy = t.clientY - st.y0;
        const zoomed = zr.current.z > 1.02;
        // deslizar para cambiar de hoja (solo sin zoom; con zoom el dedo mueve la hoja)
        if (!zoomed && Math.abs(dx) > 50 && Math.abs(dx) > Math.abs(dy)) {
          hideControls();
          return step(dx < 0 ? 1 : -1);
        }
        if (st.moved || Date.now() - st.t0 > 400) return;
        // doble toque: zoom a 2,5× en el punto / volver a ajustar
        const now = Date.now();
        const prev = lastTap.current;
        lastTap.current = { t: now, x: t.clientX, y: t.clientY };
        if (now - prev.t < 300 && Math.hypot(t.clientX - prev.x, t.clientY - prev.y) < 40) {
          lastTap.current = { t: 0, x: 0, y: 0 };
          hideControls();
          if (zoomed) resetZoom();
          else {
            const z = 2.5;
            zr.current = { z, tx: -(t.clientX - box.w / 2) * (z - 1), ty: -(t.clientY - box.h / 2) * (z - 1) };
            clampT();
            applyZoom();
            setZc(z);
            showPill(false);
          }
          return;
        }
        const f = t.clientX / window.innerWidth;
        if (!zoomed && f > 0.7) {
          hideControls();
          step(1);
        } else if (!zoomed && f < 0.3) {
          hideControls();
          step(-1);
        } else if (controls) hideControls();
        else showControls();
      }}
      onTouchCancel={() => {
        const st = g.current;
        st.mode = 'none';
        st.pinched = false;
        lastTap.current = { t: 0, x: 0, y: 0 };
      }}
    >
      <div ref={stage} className="relative bg-white will-change-transform" style={{ width: dim?.w ?? 0, height: dim?.h ?? 0 }}>
        <canvas ref={canvas} className="absolute inset-0 h-full w-full" />
        {dim && <AnnotationShapes index={page - 1} size={{ w: dim.w / dim.scale, h: dim.h / dim.scale }} scale={dim.scale} />}
      </div>

      {/* Porcentaje de zoom mientras se pellizca */}
      <div
        ref={zoomPill}
        className="pointer-events-none absolute left-1/2 top-4 -translate-x-1/2 rounded-full bg-black/60 px-3 py-1 font-mono text-xs text-white transition-opacity duration-slow"
        style={{ opacity: 0, marginTop: 'var(--sat)' }}
      />

      {/* Indicador discreto al cambiar de hoja */}
      <div
        className={`pointer-events-none absolute right-3 top-3 rounded-full bg-black/55 px-3 py-1 font-mono text-xs text-white ${fade}`}
        style={{ opacity: flash && !controls ? 1 : 0, marginTop: 'var(--sat)' }}
      >
        {page} / {total}
      </div>

      {/* Consejo inicial (solo la primera vez) */}
      <div
        className={`pointer-events-none absolute left-1/2 max-w-[90vw] -translate-x-1/2 rounded-2xl bg-black/60 px-4 py-2 text-center text-sm text-white ${fade}`}
        style={{ bottom: 'calc(24px + var(--sab))', opacity: hint && !controls ? 1 : 0 }}
      >
        Bordes: cambiar de hoja · Centro: opciones · Pellizca: zoom
      </div>

      {/* Controles: solo aparecen al tocar el centro y se esconden solos */}
      <div
        className={`absolute left-1/2 flex -translate-x-1/2 items-center gap-1 rounded-full bg-black/70 px-2 py-1 text-white shadow-3 backdrop-blur ${fade}`}
        style={{ bottom: 'calc(20px + var(--sab))', opacity: controls ? 1 : 0, pointerEvents: controls ? 'auto' : 'none' }}
        onTouchStart={(e) => {
          e.stopPropagation();
          showControls();
        }}
        onTouchEnd={(e) => e.stopPropagation()}
      >
        <IconButton icon="chevronLeft" label="Hoja anterior" disabled={page <= 1} onClick={() => { step(-1); showControls(); }} />
        <span className="min-w-[72px] text-center font-mono text-sm">{page} / {total}</span>
        <IconButton icon="chevronRight" label="Hoja siguiente" disabled={page >= total} onClick={() => { step(1); showControls(); }} />
        <IconButton icon="close" label="Salir de la presentación" onClick={exit} />
      </div>
    </div>
  );
}
