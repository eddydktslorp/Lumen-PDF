import { useCallback, useEffect, useRef, useState } from 'react';
import { useDoc } from '@/store/documentStore';
import { useViewer } from '@/store/viewerStore';
import { useUi } from '@/store/uiStore';
import { AnnotationShapes } from '@/viewer/AnnotationLayer';
import { IconButton } from '@/ui/Button';

/**
 * Modo presentación: pantalla completa, una página a la vez, fondo negro.
 * ←/→/↑/↓/Espacio/RePág/AvPág navegan · clic = siguiente · clic derecho = anterior
 * Inicio/Fin · B = pantalla en negro · Esc = salir
 */
export function Presentation() {
  const pdf = useDoc((s) => s.pdf);
  const total = useDoc((s) => s.numPages);
  const version = useDoc((s) => s.version);
  const stop = useUi((s) => s.stopPresenting);

  const [page, setPage] = useState(() => useViewer.getState().page);
  const [box, setBox] = useState({ w: window.innerWidth, h: window.innerHeight });
  const [dim, setDim] = useState<{ w: number; h: number; scale: number } | null>(null);
  const [black, setBlack] = useState(false);
  const [bar, setBar] = useState(true);
  const canvas = useRef<HTMLCanvasElement>(null);
  const idle = useRef<number>();

  const go = useCallback((n: number) => setPage((p) => Math.min(total, Math.max(1, typeof n === 'number' ? n : p))), [total]);
  const step = useCallback((d: number) => setPage((p) => Math.min(total, Math.max(1, p + d))), [total]);

  const exit = useCallback(() => {
    useViewer.getState().goTo(page);
    stop();
  }, [page, stop]);

  /* Tamaño de la pantalla */
  useEffect(() => {
    const r = () => setBox({ w: window.innerWidth, h: window.innerHeight });
    window.addEventListener('resize', r);
    return () => window.removeEventListener('resize', r);
  }, []);

  /* Si el usuario sale de pantalla completa (Esc del navegador/Electron), se sale también del modo */
  useEffect(() => {
    const onFs = () => {
      if (!document.fullscreenElement) exit();
    };
    document.addEventListener('fullscreenchange', onFs);
    return () => document.removeEventListener('fullscreenchange', onFs);
  }, [exit]);

  /* Teclado */
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const k = e.key;
      const next = ['ArrowRight', 'ArrowDown', 'PageDown', ' ', 'Enter'];
      const prev = ['ArrowLeft', 'ArrowUp', 'PageUp', 'Backspace'];
      if (next.includes(k)) step(1);
      else if (prev.includes(k)) step(-1);
      else if (k === 'Home') go(1);
      else if (k === 'End') go(total);
      else if (k === 'Escape') exit();
      else if (k === 'b' || k === 'B' || k === '.') setBlack((b) => !b);
      else return;
      e.preventDefault();
      e.stopPropagation();
    };
    window.addEventListener('keydown', onKey, true);
    return () => window.removeEventListener('keydown', onKey, true);
  }, [step, go, total, exit]);

  /* Dibujo de la página ajustada a la pantalla */
  useEffect(() => {
    if (!pdf) return;
    let cancelled = false;
    let task: { cancel: () => void } | null = null;
    (async () => {
      try {
        const p = await pdf.getPage(page);
        const v1 = p.getViewport({ scale: 1 });
        const scale = Math.min(box.w / v1.width, box.h / v1.height);
        const vp = p.getViewport({ scale });
        const dpr = window.devicePixelRatio || 1;
        const off = document.createElement('canvas');
        off.width = Math.floor(vp.width * dpr);
        off.height = Math.floor(vp.height * dpr);
        const rt = p.render({ canvasContext: off.getContext('2d')!, viewport: vp, transform: dpr !== 1 ? [dpr, 0, 0, dpr, 0, 0] : undefined });
        task = rt;
        await rt.promise;
        const c = canvas.current;
        if (cancelled || !c) return;
        c.width = off.width;
        c.height = off.height;
        c.getContext('2d')!.drawImage(off, 0, 0);
        setDim({ w: vp.width, h: vp.height, scale });
      } catch {
        /* cancelado */
      }
    })();
    return () => {
      cancelled = true;
      task?.cancel();
    };
  }, [pdf, version, page, box]);

  /* Barra de controles y cursor: se ocultan tras 2,5 s sin mover el ratón */
  const wake = () => {
    setBar(true);
    window.clearTimeout(idle.current);
    idle.current = window.setTimeout(() => setBar(false), 2500);
  };
  useEffect(() => {
    wake();
    return () => window.clearTimeout(idle.current);
  }, []);

  /* Rueda del ratón */
  const wheelLock = useRef(0);
  const onWheel = (e: React.WheelEvent) => {
    const now = Date.now();
    if (now - wheelLock.current < 250 || Math.abs(e.deltaY) < 8) return;
    wheelLock.current = now;
    step(e.deltaY > 0 ? 1 : -1);
  };

  return (
    <div
      className="fixed inset-0 flex items-center justify-center bg-black"
      style={{ zIndex: 500, cursor: bar ? 'default' : 'none' }}
      onMouseMove={wake}
      onClick={() => step(1)}
      onContextMenu={(e) => {
        e.preventDefault();
        step(-1);
      }}
      onWheel={onWheel}
    >
      <div className="relative bg-white" style={{ width: dim?.w ?? 0, height: dim?.h ?? 0, visibility: black ? 'hidden' : 'visible' }}>
        <canvas ref={canvas} className="absolute inset-0 h-full w-full" />
        {dim && <AnnotationShapes index={page - 1} size={{ w: dim.w / dim.scale, h: dim.h / dim.scale }} scale={dim.scale} />}
      </div>

      <div
        className="absolute bottom-6 left-1/2 flex -translate-x-1/2 items-center gap-1 rounded-xl border border-line bg-surface/90 px-2 py-1 shadow-3 backdrop-blur transition-opacity duration-slow"
        style={{ opacity: bar ? 1 : 0, pointerEvents: bar ? 'auto' : 'none' }}
        onClick={(e) => e.stopPropagation()}
        onContextMenu={(e) => e.stopPropagation()}
      >
        <IconButton icon="chevronLeft" label="Anterior" side="top" disabled={page <= 1} onClick={() => step(-1)} />
        <span className="min-w-[72px] text-center font-mono text-sm text-fg">
          {page} / {total}
        </span>
        <IconButton icon="chevronRight" label="Siguiente" side="top" disabled={page >= total} onClick={() => step(1)} />
        <span className="mx-1 h-5 w-px bg-line" />
        <IconButton icon="close" label="Salir de la presentación" shortcut="Esc" side="top" onClick={exit} />
      </div>
    </div>
  );
}
