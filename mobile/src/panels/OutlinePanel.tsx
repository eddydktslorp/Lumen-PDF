import { useEffect, useState } from 'react';
import { useDoc } from '@/store/documentStore';
import { useViewer } from '@/store/viewerStore';
import { Icon } from '@/design/icons';
import { EmptyHint, Spinner } from '@/ui/Controls';
import type { PDFDocumentProxy } from '@/types';

interface Node {
  title: string;
  page: number | null;
  y: number;
  children: Node[];
}

interface RawItem {
  title: string;
  dest: string | unknown[] | null;
  items: RawItem[];
}
type RawOutline = RawItem[];

async function resolve(pdf: PDFDocumentProxy, items: RawOutline): Promise<Node[]> {
  return Promise.all(
    items.map(async (it) => {
      let page: number | null = null;
      let y = 0;
      try {
        const dest = typeof it.dest === 'string' ? await pdf.getDestination(it.dest) : it.dest;
        if (dest && dest[0]) {
          page = (await pdf.getPageIndex(dest[0] as never)) + 1;
          const p = await pdf.getPage(page);
          const vp = p.getViewport({ scale: 1 });
          const yy = typeof dest[3] === 'number' ? dest[3] : null;
          if (yy !== null) y = vp.convertToViewportPoint(0, yy)[1];
        }
      } catch {
        /* destino no resoluble */
      }
      return { title: it.title, page, y, children: await resolve(pdf, it.items ?? []) };
    }),
  );
}

function Row({ n, depth }: { n: Node; depth: number }) {
  const [open, setOpen] = useState(depth < 1);
  return (
    <div>
      <div className="flex items-center" style={{ paddingLeft: depth * 12 }}>
        <button type="button" aria-label="Expandir" className={`grid h-10 w-10 place-items-center text-fg-faint ${n.children.length ? '' : 'invisible'}`} onClick={() => setOpen(!open)}>
          <Icon name={open ? 'chevronDown' : 'chevronRight'} size={14} />
        </button>
        <button type="button" className="list-row min-w-0 flex-1" disabled={n.page === null} onClick={() => n.page && useViewer.getState().goTo(n.page, n.y)}>
          <span className="truncate">{n.title}</span>
          {n.page && <span className="ml-auto shrink-0 text-xs text-fg-faint">{n.page}</span>}
        </button>
      </div>
      {open && n.children.map((c, i) => <Row key={i} n={c} depth={depth + 1} />)}
    </div>
  );
}

export function OutlinePanel() {
  const pdf = useDoc((s) => s.pdf);
  const version = useDoc((s) => s.version);
  const [nodes, setNodes] = useState<Node[] | null>(null);

  useEffect(() => {
    if (!pdf) return;
    let cancelled = false;
    setNodes(null);
    pdf
      .getOutline()
      .then((o) => (o ? resolve(pdf, o as RawOutline) : []))
      .then((n) => !cancelled && setNodes(n))
      .catch(() => !cancelled && setNodes([]));
    return () => {
      cancelled = true;
    };
  }, [pdf, version]);

  if (nodes === null) return <div className="grid h-full place-items-center"><Spinner /></div>;
  if (!nodes.length) return <EmptyHint icon="list" title="Sin marcadores">Este documento no incluye tabla de contenido.</EmptyHint>;
  return <div className="h-full overflow-y-auto p-2">{nodes.map((n, i) => <Row key={i} n={n} depth={0} />)}</div>;
}
