import { useEffect, useRef, useState } from 'react';
import { useDoc } from '@/store/documentStore';
import { useViewer } from '@/store/viewerStore';
import { Icon } from '@/design/icons';
import { Button, IconButton } from '@/ui/Button';
import { Spinner } from '@/ui/Controls';
import { deleteSelectedPages, movePage, rotatePages } from '@/core/session';
import { getCommand, runCommand } from '@/core/commands';

function Thumb({ index, root }: { index: number; root: HTMLElement | null }) {
  const pdf = useDoc((s) => s.pdf);
  const version = useDoc((s) => s.version);
  const size = useDoc((s) => s.pageSizes[index]);
  const current = useViewer((s) => s.page === index + 1);
  const selected = useViewer((s) => s.selectedPages.includes(index));
  const wrap = useRef<HTMLDivElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const [near, setNear] = useState(false);
  const [over, setOver] = useState(false);

  useEffect(() => {
    if (!wrap.current || !root) return;
    const io = new IntersectionObserver(([e]) => setNear(e.isIntersecting), { root, rootMargin: '400px 0px' });
    io.observe(wrap.current);
    return () => io.disconnect();
  }, [root]);

  useEffect(() => {
    if (!near || !pdf || !size) return;
    let cancelled = false;
    // Las miniaturas esperan un poco: la página principal tiene prioridad al abrir
    const delay = setTimeout(async () => {
      try {
        const page = await pdf.getPage(index + 1);
        const c = canvas.current;
        if (!c || cancelled) return;
        const s = (176 * (window.devicePixelRatio || 1)) / size.w;
        const vp = page.getViewport({ scale: s });
        c.width = vp.width;
        c.height = vp.height;
        await page.render({ canvasContext: c.getContext('2d')!, viewport: vp }).promise;
      } catch {
        /* cancelado */
      }
    }, 250);
    return () => {
      cancelled = true;
      clearTimeout(delay);
    };
  }, [near, pdf, version, index, size]);

  useEffect(() => {
    if (current) wrap.current?.scrollIntoView({ block: 'nearest' });
  }, [current]);

  if (!size) return null;
  const select = (e: React.MouseEvent) => {
    const v = useViewer.getState();
    if (e.ctrlKey || e.metaKey) v.setSelectedPages(selected ? v.selectedPages.filter((i) => i !== index) : [...v.selectedPages, index]);
    else if (e.shiftKey && v.selectedPages.length) {
      const a = v.selectedPages[v.selectedPages.length - 1];
      const [lo, hi] = a < index ? [a, index] : [index, a];
      v.setSelectedPages(Array.from({ length: hi - lo + 1 }, (_, i) => lo + i));
    } else v.setSelectedPages([index]);
    v.goTo(index + 1);
  };

  return (
    <div
      ref={wrap}
      draggable
      onDragStart={(e) => e.dataTransfer.setData('text/lumen-page', String(index))}
      onDragOver={(e) => {
        e.preventDefault();
        setOver(true);
      }}
      onDragLeave={() => setOver(false)}
      onDrop={(e) => {
        e.preventDefault();
        setOver(false);
        const from = Number(e.dataTransfer.getData('text/lumen-page'));
        if (Number.isFinite(from) && from !== index) void movePage(from, index);
      }}
      onClick={select}
      className={`flex cursor-pointer flex-col items-center gap-1 rounded-md p-2 transition-colors duration-fast ${selected ? 'bg-accent/20' : current ? 'bg-surface-3' : 'hover:bg-surface-2'} ${over ? 'outline outline-2 outline-accent' : ''}`}
    >
      <div className={`overflow-hidden rounded-sm bg-white shadow-1 ${current ? 'ring-2 ring-accent' : ''}`} style={{ width: 176, height: (176 * size.h) / size.w }}>
        {near && <canvas ref={canvas} style={{ width: '100%', height: '100%' }} />}
      </div>
      <span className={`text-xs ${current ? 'font-semibold text-fg' : 'text-fg-muted'}`}>{index + 1}</span>
    </div>
  );
}

export function ThumbnailsPanel() {
  const n = useDoc((s) => s.numPages);
  const selected = useViewer((s) => s.selectedPages.length);
  const [root, setRoot] = useState<HTMLDivElement | null>(null);
  return (
    <div className="flex h-full flex-col">
      <div className="flex shrink-0 items-center gap-0.5 border-b border-line px-2 py-1.5">
        <IconButton icon="rotateCcw" label="Rotar a la izquierda" shortcut={getCommand('pages.rotateCCW')!.shortcut} onClick={() => void rotatePages(-90)} />
        <IconButton icon="rotateCw" label="Rotar a la derecha" shortcut={getCommand('pages.rotateCW')!.shortcut} onClick={() => void rotatePages(90)} />
        <IconButton icon="plus" label="Insertar página en blanco" shortcut={getCommand('pages.insertBlank')!.shortcut} onClick={() => runCommand('pages.insertBlank')} />
        <IconButton icon="copy" label="Extraer páginas" onClick={() => runCommand('pages.extract')} />
        <IconButton icon="trash" label="Eliminar páginas" shortcut={getCommand('pages.delete')!.shortcut} onClick={() => void deleteSelectedPages()} />
        <span className="ml-auto pr-1 text-xs text-fg-faint">{selected ? `${selected} sel.` : `${n} pág.`}</span>
      </div>
      <div ref={setRoot} className="min-h-0 flex-1 space-y-1 overflow-y-auto p-2">
        {Array.from({ length: n }, (_, i) => (
          <Thumb key={i} index={i} root={root} />
        ))}
      </div>
    </div>
  );
}

export { Button, Icon, Spinner };
