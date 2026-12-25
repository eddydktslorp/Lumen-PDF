import { memo, useEffect, useMemo, useRef } from 'react';
import { pdfjs } from '@/core/pdfjs';
import { hit } from '@/core/geometry';
import { useNear } from '@/hooks/useNear';
import { useDoc } from '@/store/documentStore';
import { useViewer } from '@/store/viewerStore';
import { useAnn } from '@/store/annotationStore';
import { useUi } from '@/store/uiStore';
import type { PDFDocumentProxy, Pt } from '@/types';
import { AnnotationControls, AnnotationShapes } from './AnnotationLayer';

/* Orden de capas dentro de cada página (de abajo hacia arriba):
   1 canvas (render pdf.js) · 2 formas de anotación · 3 resultados de búsqueda ·
   4 capa de texto (selección) · 5 controles (dibujo, selección, edición) */

interface LayerProps {
  pdf: PDFDocumentProxy;
  version: number;
  index: number;
  scale: number;
}

/* Límites de memoria para que el zoom alto no dispare el coste de rasterizado en móvil. */
const MAX_CANVAS_SIDE = 2400;
const MAX_CANVAS_PIXELS = 3_000_000;

/* pdf.js es costoso en móvil. Una sola tarea a la vez evita que un pellizco dispare
 * varios rasterizados de 4 MP simultáneos y congele el hilo principal. La página
 * actual se atiende primero; el textLayer va después de todos los canvas cercanos. */
interface RenderJob {
  priority: number;
  run: () => Promise<void>;
}
const renderQueue: RenderJob[] = [];
let activeRenders = 0;
const MAX_ACTIVE_RENDERS = 1;
function pumpRenderQueue() {
  if (activeRenders >= MAX_ACTIVE_RENDERS) return;
  const job = renderQueue.shift();
  if (!job) return;
  activeRenders++;
  void Promise.resolve().then(job.run).catch(() => {}).finally(() => {
    activeRenders--;
    pumpRenderQueue();
  });
}
function enqueueRender(priority: number, run: () => Promise<void>) {
  renderQueue.push({ priority, run });
  renderQueue.sort((a, b) => a.priority - b.priority);
  pumpRenderQueue();
}

function CanvasLayer({ pdf, version, index, scale, invert }: LayerProps & { invert: boolean }) {
  const ref = useRef<HTMLCanvasElement>(null);
  const seen = useRef(false);
  useEffect(() => {
    let cancelled = false;
    let task: { cancel: () => void } | null = null;
    const isRescale = seen.current;
    seen.current = true;
    const t = setTimeout(async () => {
      if (cancelled) return;
      const current = useViewer.getState().page;
      enqueueRender(Math.abs(index + 1 - current), async () => {
        if (cancelled) return;
        try {
          const page = await pdf.getPage(index + 1);
          if (cancelled) return;
          const base = page.getViewport({ scale: 1 });
          const dpr = Math.min(window.devicePixelRatio || 1, 2);
          const renderScale = Math.min(
            scale * dpr,
            MAX_CANVAS_SIDE / Math.max(base.width, base.height),
            Math.sqrt(MAX_CANVAS_PIXELS / (base.width * base.height)),
          );
          const vp = page.getViewport({ scale: renderScale });
          // Se dibuja fuera de pantalla y luego se copia: evita el parpadeo al hacer zoom
          const off = document.createElement('canvas');
          off.width = Math.max(1, Math.floor(vp.width));
          off.height = Math.max(1, Math.floor(vp.height));
          const rt = page.render({ canvasContext: off.getContext('2d')!, viewport: vp });
          task = rt;
          await rt.promise;
          task = null;
          const c = ref.current;
          if (cancelled || !c) return;
          c.width = off.width;
          c.height = off.height;
          c.getContext('2d')!.drawImage(off, 0, 0);
        } catch {
          /* render cancelado o documento reemplazado */
        }
      });
    }, isRescale ? 120 : 0);
    return () => {
      cancelled = true;
      clearTimeout(t);
      task?.cancel();
    };
  }, [pdf, version, index, scale]);

  return <canvas ref={ref} className="absolute inset-0 h-full w-full" style={invert ? { filter: 'invert(1) hue-rotate(180deg)' } : undefined} />;
}

function TextLayerView({ pdf, version, index, scale, interactive }: LayerProps & { interactive: boolean }) {
  const ref = useRef<HTMLDivElement>(null);
  const seen = useRef(false);
  useEffect(() => {
    let cancelled = false;
    let layer: InstanceType<typeof pdfjs.TextLayer> | null = null;
    const isRescale = seen.current;
    seen.current = true;
    const t = setTimeout(async () => {
      if (cancelled) return;
      const current = useViewer.getState().page;
      enqueueRender(1000 + Math.abs(index + 1 - current), async () => {
        if (cancelled) return;
        try {
          const page = await pdf.getPage(index + 1);
          const el = ref.current;
          if (cancelled || !el) return;
          el.replaceChildren();
          layer = new pdfjs.TextLayer({ textContentSource: page.streamTextContent(), container: el, viewport: page.getViewport({ scale }) });
          await layer.render();
        } catch {
          /* cancelado */
        }
      });
    }, isRescale ? 200 : 80);
    return () => {
      cancelled = true;
      clearTimeout(t);
      layer?.cancel();
    };
  }, [pdf, version, index, scale]);

  return <div ref={ref} className="textLayer" style={{ pointerEvents: interactive ? 'auto' : 'none' }} />;
}

function SearchLayer({ index, scale }: { index: number; scale: number }) {
  const hits = useViewer((s) => s.hits);
  const active = useViewer((s) => s.active);
  const mine = useMemo(() => hits.map((h, i) => ({ h, i })).filter((x) => x.h.page === index), [hits, index]);
  if (!mine.length) return null;
  return (
    <div className="pointer-events-none absolute inset-0">
      {mine.flatMap(({ h, i }) =>
        h.rects.map((r, k) => (
          <div
            key={`${i}-${k}`}
            className="absolute rounded-[2px]"
            style={{
              left: r.x * scale,
              top: r.y * scale,
              width: r.w * scale,
              height: r.h * scale,
              background: i === active ? 'rgb(var(--c-accent) / 0.55)' : 'rgb(var(--c-warning) / 0.4)',
              mixBlendMode: 'multiply',
            }}
          />
        )),
      )}
    </div>
  );
}

const TEXT_TOOLS = ['select', 'highlight', 'underline', 'strike'];

export const PageView = memo(function PageView({
  index,
  root,
  suppressClickUntil,
}: {
  index: number;
  root: HTMLElement | null;
  suppressClickUntil: { current: number };
}) {
  const pdf = useDoc((s) => s.pdf);
  const version = useDoc((s) => s.version);
  const size = useDoc((s) => s.pageSizes[index]);
  const scale = useViewer((s) => s.scale);
  const tool = useAnn((s) => s.tool);
  const invert = useUi((s) => s.docInvert);
  const ref = useRef<HTMLDivElement>(null);
  const near = useNear(ref, root);

  if (!size) return null;
  const w = size.w * scale;
  const h = size.h * scale;

  const toBase = (e: React.MouseEvent): Pt => {
    const r = ref.current!.getBoundingClientRect();
    return [(e.clientX - r.left) / scale, (e.clientY - r.top) / scale];
  };
  const pick = (e: React.MouseEvent) => {
    const p = toBase(e);
    const list = useAnn.getState().items.filter((a) => a.page === index);
    return [...list].reverse().find((a) => hit(a, p, 4 / scale + 2));
  };

  // Toque: selecciona una anotación; sobre una ya seleccionada de texto/nota, la edita.
  // Toque en vacío (modo Leer): oculta/muestra las barras (modo inmersivo).
  const onClick = (e: React.MouseEvent) => {
    if (performance.now() < suppressClickUntil.current) return;
    if (tool !== 'select') return;
    const sel = window.getSelection();
    if (sel && !sel.isCollapsed) return;
    const a = pick(e);
    const ann = useAnn.getState();
    if (a && ann.selectedId === a.id && (a.type === 'text' || a.type === 'note')) {
      ann.startEditing(a.id);
      return;
    }
    ann.select(a?.id ?? null);
    if (!a) useUi.getState().toggleChrome();
  };

  return (
    <div
      ref={ref}
      data-page={index + 1}
      className="relative shrink-0 bg-white shadow-page ring-1 ring-black/10"
      style={{ width: w, height: h, ['--scale-factor' as string]: scale, ['--total-scale-factor' as string]: scale }}
      onClick={onClick}
    >
      {near && pdf ? (
        <>
          <CanvasLayer pdf={pdf} version={version} index={index} scale={scale} invert={invert} />
          <AnnotationShapes index={index} size={size} />
          <SearchLayer index={index} scale={scale} />
          <TextLayerView pdf={pdf} version={version} index={index} scale={scale} interactive={TEXT_TOOLS.includes(tool)} />
          <AnnotationControls index={index} size={size} />
        </>
      ) : (
        <div className="absolute inset-0 grid place-items-center text-sm text-neutral-400">{index + 1}</div>
      )}
    </div>
  );
});
