import { useEffect, useRef, useState } from 'react';
import { useDoc } from '@/store/documentStore';
import { useViewer } from '@/store/viewerStore';
import { useUi } from '@/store/uiStore';
import { deleteSelectedPages, rotatePages } from '@/core/session';
import { runCommand } from '@/core/commands';
import { IconButton } from '@/ui/Button';

const COLS = 3;

function Thumb({ index, root }: { index: number; root: HTMLElement | null }) {
  const pdf = useDoc((s) => s.pdf);
  const version = useDoc((s) => s.version);
  const size = useDoc((s) => s.pageSizes[index]);
  const current = useViewer((s) => s.page === index + 1);
  const selected = useViewer((s) => s.selectedPages.includes(index));
  const wrap = useRef<HTMLButtonElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const [near, setNear] = useState(false);
  const press = useRef(0);
  const longPress = useRef(false);

  useEffect(() => {
    if (!wrap.current || !root) return;
    const io = new IntersectionObserver(([e]) => setNear(e.isIntersecting), { root, rootMargin: '300px 0px' });
    io.observe(wrap.current);
    return () => io.disconnect();
  }, [root]);

  useEffect(() => {
    if (!near || !pdf || !size) return;
    let cancelled = false;
    const t = setTimeout(async () => {
      try {
        const page = await pdf.getPage(index + 1);
        const c = canvas.current;
        if (!c || cancelled) return;
        const vp = page.getViewport({ scale: (120 * Math.min(2, window.devicePixelRatio || 1)) / size.w });
        c.width = vp.width;
        c.height = vp.height;
        await page.render({ canvasContext: c.getContext('2d')!, viewport: vp }).promise;
      } catch {
        /* cancelado */
      }
    }, 120);
    return () => {
      cancelled = true;
      clearTimeout(t);
    };
  }, [near, pdf, version, index, size]);

  useEffect(() => {
    if (current) wrap.current?.scrollIntoView({ block: 'center' });
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  if (!size) return null;
  const toggle = () => {
    const v = useViewer.getState();
    v.setSelectedPages(selected ? v.selectedPages.filter((i) => i !== index) : [...v.selectedPages, index]);
  };
  const tap = () => {
    if (useViewer.getState().selectedPages.length) return toggle();
    useViewer.getState().goTo(index + 1);
    useUi.getState().setDialog(null);
  };
  const clearPress = () => {
    window.clearTimeout(press.current);
    press.current = 0;
  };
  const startPress = () => {
    longPress.current = false;
    clearPress();
    press.current = window.setTimeout(() => {
      longPress.current = true;
      toggle();
    }, 450);
  };
  const onTap = () => {
    if (longPress.current) {
      longPress.current = false;
      return;
    }
    tap();
  };
  return (
    <button
      ref={wrap}
      type="button"
      onClick={onTap}
      onPointerDown={startPress}
      onPointerUp={clearPress}
      onPointerLeave={clearPress}
      onPointerCancel={clearPress}
      onContextMenu={(e) => e.preventDefault()}
      className={`relative flex flex-col items-center gap-1 rounded-lg p-1.5 transition-colors ${selected ? 'bg-accent/25' : current ? 'bg-surface-3' : ''}`}
    >
      <div className={`overflow-hidden rounded-sm bg-white shadow-1 ${current ? 'ring-2 ring-accent' : ''}`} style={{ width: '100%', aspectRatio: `${size.w} / ${size.h}` }}>
        {near && <canvas ref={canvas} className="h-full w-full" />}
      </div>
      <span className={`text-xs ${current ? 'font-semibold text-fg' : 'text-fg-muted'}`}>{index + 1}</span>
      {selected && <span className="absolute right-2 top-2 grid h-5 w-5 place-items-center rounded-full bg-accent text-[11px] text-accent-fg">✓</span>}
    </button>
  );
}

/** Miniaturas en cuadrícula. Toque = ir a la página · mantener pulsado = seleccionar varias */
export function PagesSheetBody() {
  const n = useDoc((s) => s.numPages);
  const sel = useViewer((s) => s.selectedPages.length);
  const [root, setRoot] = useState<HTMLDivElement | null>(null);
  useEffect(() => () => useViewer.getState().setSelectedPages([]), []);
  return (
    <div className="flex h-full flex-col">
      <div className="-mx-1 flex shrink-0 items-center gap-1 pb-2">
        <IconButton icon="rotateCcw" label="Rotar a la izquierda" onClick={() => void rotatePages(-90)} />
        <IconButton icon="rotateCw" label="Rotar a la derecha" onClick={() => void rotatePages(90)} />
        <IconButton icon="plus" label="Insertar página en blanco" onClick={() => runCommand('pages.insertBlank')} />
        <IconButton icon="copy" label="Extraer páginas" onClick={() => runCommand('pages.extract')} />
        <IconButton icon="trash" label="Eliminar páginas" onClick={() => void deleteSelectedPages()} />
        <span className="ml-auto pr-2 text-xs text-fg-faint">{sel ? `${sel} seleccionada(s)` : 'Mantén pulsado para seleccionar'}</span>
      </div>
      <div ref={setRoot} className="grid min-h-0 flex-1 content-start gap-2 overflow-y-auto" style={{ gridTemplateColumns: `repeat(${COLS}, minmax(0, 1fr))` }}>
        {Array.from({ length: n }, (_, i) => (
          <Thumb key={i} index={i} root={root} />
        ))}
      </div>
    </div>
  );
}
