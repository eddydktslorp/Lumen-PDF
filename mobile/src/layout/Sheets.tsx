import { useEffect, useRef, useState } from 'react';
import { ANNOTATION_COLORS } from '@/design/tokens';
import { toolById, SHEET_TITLES, MORE_SECTIONS, SHEET_ENTRIES } from '@/design/navigation';
import { Icon } from '@/design/icons';
import { getCommand, isEnabled, runCommand } from '@/core/commands';
import { getMetadata, parseRanges, extractPages, type Metadata } from '@/core/pageOps';
import { bytesWithAnnotations, saveMetadata, splitDocument } from '@/core/session';
import { printBytes } from '@/core/fileio';
import { useAnn } from '@/store/annotationStore';
import { useDoc } from '@/store/documentStore';
import { useViewer } from '@/store/viewerStore';
import { useUi } from '@/store/uiStore';
import { Button } from '@/ui/Button';
import { Field, Segmented, Slider, Switch, Divider } from '@/ui/Controls';
import { Sheet } from '@/ui/Sheet';
import { PagesSheetBody } from './PagesSheet';
import { SettingsBody } from './SettingsSheet';
import type { DialogId } from '@/types';

const close = () => useUi.getState().setDialog(null);
const WIDTH_TOOLS = ['ink', 'rect', 'ellipse', 'arrow'];
const OPACITY_TOOLS = ['highlight', 'underline', 'strike', 'ink', 'rect', 'ellipse'];

/* ------------------------------ Estilo ------------------------------ */
export function StyleBody() {
  const tool = useAnn((s) => s.tool);
  const selectedId = useAnn((s) => s.selectedId);
  const sel = useAnn((s) => s.items.find((a) => a.id === s.selectedId));
  const style = useAnn((s) => s.style);
  const setStyle = useAnn((s) => s.setStyle);
  const kind = sel ? sel.type : tool;
  if (kind === 'select' || kind === 'hand' || kind === 'eraser')
    return <p className="py-4 text-sm text-fg-muted">{kind === 'select' ? 'Elige una herramienta en “Anotar” o toca una anotación para cambiar su estilo.' : toolById(kind as never)?.hint}</p>;
  if (kind === 'signature')
    return (
      <div className="space-y-3 py-2">
        <p className="text-sm text-fg-muted">{sel ? 'Arrastra la firma para moverla y usa el círculo de la esquina para cambiar su tamaño.' : toolById('signature').hint}</p>
        <Button icon="signature" onClick={() => useUi.getState().setDialog('signature')}>Cambiar firma…</Button>
      </div>
    );
  return (
    <div className="space-y-5 py-2">
      <div>
        <span className="mb-2 block text-xs text-fg-muted">Color</span>
        <div className="grid grid-cols-8 gap-2">
          {ANNOTATION_COLORS.map((c) => (
            <button key={c.id} type="button" aria-label={c.label} onClick={() => setStyle({ color: c.value })} className={`aspect-square rounded-full border transition-transform active:scale-90 ${style.color === c.value ? 'border-fg ring-2 ring-accent' : 'border-line-strong'}`} style={{ background: c.value }} />
          ))}
        </div>
      </div>
      {WIDTH_TOOLS.includes(kind) && <Slider label="Grosor" value={style.width} min={1} max={16} onChange={(v) => setStyle({ width: v })} format={(v) => `${v} pt`} />}
      {OPACITY_TOOLS.includes(kind) && <Slider label="Opacidad" value={style.opacity} min={0.1} max={1} step={0.05} onChange={(v) => setStyle({ opacity: v })} format={(v) => `${Math.round(v * 100)}%`} />}
      {kind === 'text' && <Slider label="Tamaño de texto" value={style.fontSize} min={8} max={72} onChange={(v) => setStyle({ fontSize: v })} format={(v) => `${v} pt`} />}
      {(kind === 'rect' || kind === 'ellipse') && <Switch label="Relleno" checked={style.fill} onChange={(v) => setStyle({ fill: v })} />}
      {selectedId && <Button variant="danger" icon="trash" onClick={() => { useAnn.getState().remove(selectedId); close(); }}>Eliminar anotación</Button>}
    </div>
  );
}

/* ------------------------------ Propiedades ------------------------------ */
function InfoBody() {
  const bytes = useDoc((s) => s.bytes);
  const version = useDoc((s) => s.version);
  const encrypted = useDoc((s) => !!s.password);
  const [meta, setMeta] = useState<Metadata | null>(null);
  const [draft, setDraft] = useState<Metadata | null>(null);
  useEffect(() => {
    if (!bytes) return;
    let c = false;
    getMetadata(bytes).then((m) => !c && (setMeta(m), setDraft(m))).catch(() => undefined);
    return () => { c = true; };
  }, [version]); // eslint-disable-line react-hooks/exhaustive-deps
  if (!draft || !meta) return <p className="py-4 text-sm text-fg-muted">Cargando…</p>;
  const f = (k: keyof Metadata, label: string) => (
    <Field label={label}><input className="input" disabled={encrypted} value={draft[k]} onChange={(e) => setDraft({ ...draft, [k]: e.target.value })} /></Field>
  );
  return (
    <div className="space-y-3 py-2">
      {f('title', 'Título')}{f('author', 'Autor')}{f('subject', 'Asunto')}{f('keywords', 'Palabras clave')}
      <Button variant="primary" disabled={JSON.stringify(draft) === JSON.stringify(meta) || encrypted} onClick={() => void saveMetadata(draft)}>Guardar propiedades</Button>
    </div>
  );
}

/* ------------------------------ Ir a página ------------------------------ */
function GotoBody() {
  const total = useDoc((s) => s.numPages);
  const page = useViewer((s) => s.page);
  const [v, setV] = useState(String(page));
  const go = (n: number) => { useViewer.getState().goTo(n); close(); };
  return (
    <div className="space-y-4 py-2">
      <div className="flex items-center gap-2">
        <input autoFocus inputMode="numeric" className="input text-center text-lg" value={v} onChange={(e) => setV(e.target.value.replace(/\D/g, ''))} onKeyDown={(e) => e.key === 'Enter' && go(Number(v) || page)} />
        <span className="shrink-0 text-fg-muted">de {total}</span>
        <Button variant="primary" onClick={() => go(Number(v) || page)}>Ir</Button>
      </div>
      <input type="range" className="w-full accent-accent" min={1} max={total} value={Number(v) || 1} onChange={(e) => setV(e.target.value)} onPointerUp={() => go(Number(v) || page)} />
      <div className="grid grid-cols-2 gap-2">
        <Button onClick={() => go(1)}>Primera</Button>
        <Button onClick={() => go(total)}>Última</Button>
      </div>
    </div>
  );
}

/* ------------------------------ Más ------------------------------ */
function MoreBody() {
  return (
    <div className="space-y-1 pb-2">
      {MORE_SECTIONS.map((sec, i) => (
        <section key={sec.title}>
          {i > 0 && <Divider className="my-2" />}
          <h3 className="panel-title px-3 py-2">{sec.title}</h3>
          {sec.items.map((id) => {
            const entry = SHEET_ENTRIES[id];
            if (entry) return (
              <button key={id} type="button" className="menu-item" onClick={() => useUi.getState().setDialog(entry.dialog as DialogId)}>
                <Icon name={entry.icon} size={20} />{entry.label}
              </button>
            );
            const c = getCommand(id);
            if (!c) return null;
            const label = id === 'view.invert' ? (useUi.getState().docInvert ? 'Modo nocturno: activado' : c.label) : id === 'view.theme' ? (useUi.getState().theme === 'dark' ? 'Cambiar a tema claro' : 'Cambiar a tema oscuro') : c.label;
            return (
              <button key={id} type="button" className="menu-item" disabled={!isEnabled(c)} onClick={() => { const keep = ['pages.split', 'pages.extract'].includes(id); if (!keep) close(); runCommand(id); }}>
                {c.icon && <Icon name={c.icon} size={20} />}{label}
              </button>
            );
          })}
        </section>
      ))}
    </div>
  );
}

/* ------------------------------ Dividir ------------------------------ */
function SplitBody() {
  const total = useDoc((s) => s.numPages);
  const [text, setText] = useState(`1-${Math.ceil(total / 2)}, ${Math.ceil(total / 2) + 1}-${total}`);
  const [busy, setBusy] = useState(false);
  const go = async () => { setBusy(true); const ok = await splitDocument(text); setBusy(false); if (ok) close(); };
  return (
    <div className="space-y-3 py-2">
      <p className="text-sm text-fg-muted">Cada rango se guarda como un PDF independiente. El documento tiene {total} páginas.</p>
      <Field label="Rangos (separados por comas)"><input className="input" value={text} onChange={(e) => setText(e.target.value)} placeholder="1-3, 5, 8-" /></Field>
      <Button variant="primary" disabled={busy} onClick={() => void go()}>Dividir</Button>
    </div>
  );
}

/* ------------------------------ Imprimir ------------------------------ */
function PrintBody() {
  const total = useDoc((s) => s.numPages);
  const page = useViewer((s) => s.page);
  const name = useDoc((s) => s.fileName) ?? 'documento.pdf';
  const [range, setRange] = useState<'all' | 'current' | 'custom'>('all');
  const [custom, setCustom] = useState('');
  const [busy, setBusy] = useState(false);
  const go = async () => {
    try {
      setBusy(true);
      let bytes = await bytesWithAnnotations();
      if (!bytes) return;
      if (range !== 'all') {
        const idx = range === 'current' ? [page - 1] : parseRanges(custom, total).flat();
        bytes = await extractPages(bytes, idx);
      }
      await printBytes(bytes, name);
      close();
    } catch (e) {
      useUi.getState().toast((e as Error).message || 'No se pudo imprimir', 'error');
    } finally {
      setBusy(false);
    }
  };
  return (
    <div className="space-y-4 py-2">
      <Field label="Páginas">
        <Segmented value={range} onChange={setRange} options={[{ id: 'all', label: `Todas (${total})` }, { id: 'current', label: `Esta (${page})` }, { id: 'custom', label: 'Rango' }]} />
      </Field>
      {range === 'custom' && <input className="input" value={custom} onChange={(e) => setCustom(e.target.value)} placeholder="1-3, 5, 8-" />}
      <p className="text-sm text-fg-muted">Se abrirá el servicio de impresión de Android: allí eliges impresora, copias, tamaño de papel, color, orientación y dúplex, o “Guardar como PDF”.</p>
      <Button variant="primary" icon="print" disabled={busy || (range === 'custom' && !custom.trim())} onClick={() => void go()}>Continuar a imprimir</Button>
    </div>
  );
}

/* ------------------------------ Firma ------------------------------ */
const SW = 480, SH = 200;
const INK = ['#111111', '#1d4ed8', '#dc2626'];
function SignatureBody() {
  const ref = useRef<HTMLCanvasElement>(null);
  const hasSaved = useAnn((s) => !!s.pendingSignature);
  const [color, setColor] = useState('#111111');
  const [empty, setEmpty] = useState(true);
  const drawing = useRef(false);
  useEffect(() => { const ctx = ref.current!.getContext('2d')!; ctx.lineWidth = 3.5; ctx.lineCap = 'round'; ctx.lineJoin = 'round'; }, []);
  const pos = (e: React.PointerEvent) => { const r = ref.current!.getBoundingClientRect(); return [((e.clientX - r.left) / r.width) * SW, ((e.clientY - r.top) / r.height) * SH] as const; };
  const down = (e: React.PointerEvent) => {
    e.currentTarget.setPointerCapture(e.pointerId);
    drawing.current = true;
    const ctx = ref.current!.getContext('2d')!;
    ctx.strokeStyle = color;
    const [x, y] = pos(e);
    ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x + 0.01, y); ctx.stroke();
    setEmpty(false);
  };
  const move = (e: React.PointerEvent) => { if (!drawing.current) return; const [x, y] = pos(e); const ctx = ref.current!.getContext('2d')!; ctx.lineTo(x, y); ctx.stroke(); };
  const accept = () => {
    const c = ref.current!;
    const d = c.getContext('2d')!.getImageData(0, 0, SW, SH).data;
    let x1 = SW, y1 = SH, x2 = 0, y2 = 0;
    for (let y = 0; y < SH; y++) for (let x = 0; x < SW; x++) if (d[(y * SW + x) * 4 + 3] > 8) { x1 = Math.min(x1, x); x2 = Math.max(x2, x); y1 = Math.min(y1, y); y2 = Math.max(y2, y); }
    x1 = Math.max(0, x1 - 4); y1 = Math.max(0, y1 - 4); x2 = Math.min(SW, x2 + 4); y2 = Math.min(SH, y2 + 4);
    const w = x2 - x1, h = y2 - y1;
    const out = document.createElement('canvas'); out.width = w; out.height = h;
    out.getContext('2d')!.drawImage(c, x1, y1, w, h, 0, 0, w, h);
    useAnn.getState().setPendingSignature({ dataUrl: out.toDataURL('image/png'), w, h });
    close();
    useAnn.getState().setTool('signature');
    useUi.getState().setMode('edit');
    useUi.getState().toast('Toca la página donde quieres colocar la firma');
  };
  return (
    <div className="space-y-3 py-2">
      <p className="text-sm text-fg-muted">Dibuja tu firma con el dedo. Se guarda solo en este dispositivo.</p>
      <canvas ref={ref} width={SW} height={SH} aria-label="Área para dibujar la firma" className="w-full rounded-lg border border-line-strong bg-white" style={{ touchAction: 'none' }} onPointerDown={down} onPointerMove={move} onPointerUp={() => (drawing.current = false)} onPointerCancel={() => (drawing.current = false)} />
      <div className="flex items-center gap-3">
        <span className="text-xs text-fg-muted">Tinta</span>
        {INK.map((c) => <button key={c} type="button" aria-label={`Color de firma ${c}`} aria-pressed={color === c} onClick={() => setColor(c)} className={`h-10 w-10 rounded-full border ${color === c ? 'border-fg ring-2 ring-accent' : 'border-line-strong'}`} style={{ background: c }} />)}
        <Button variant="ghost" className="ml-auto" disabled={empty} onClick={() => { ref.current!.getContext('2d')!.clearRect(0, 0, SW, SH); setEmpty(true); }}>Borrar</Button>
      </div>
      <Button variant="primary" disabled={empty} onClick={accept}>Usar firma</Button>
      {hasSaved && (
        <Button
          variant="ghost"
          onClick={() => {
            useAnn.getState().setPendingSignature(null);
            useUi.getState().toast('Firma guardada eliminada', 'success');
          }}
        >
          Olvidar firma guardada
        </Button>
      )}
    </div>
  );
}

/* ------------------------------ Contenedor ------------------------------ */
export function Sheets() {
  const d = useUi((s) => s.dialog);
  if (!d) return null;
  const common = { title: SHEET_TITLES[d] ?? '', onClose: close };
  const afterPick = (e: React.MouseEvent) => { if ((e.target as HTMLElement).closest('button')) setTimeout(close, 140); };
  switch (d) {
    case 'thumbnails': return <Sheet {...common} size="tall"><PagesSheetBody /></Sheet>;
    case 'outline': return <Sheet {...common} size="tall"><div onClick={afterPick}><PanelOutline /></div></Sheet>;
    case 'search': return <Sheet {...common} size="half" dim={false}><PanelSearch /></Sheet>;
    case 'annotations': return <Sheet {...common} size="tall"><div onClick={afterPick}><PanelAnnotations /></div></Sheet>;
    case 'forms': return <Sheet {...common} size="tall"><PanelForms /></Sheet>;
    case 'style': return <Sheet {...common}><StyleBody /></Sheet>;
    case 'info': return <Sheet {...common}><InfoBody /></Sheet>;
    case 'goto': return <Sheet {...common}><GotoBody /></Sheet>;
    case 'more': return <Sheet {...common} size="tall"><MoreBody /></Sheet>;
    case 'split': return <Sheet {...common}><SplitBody /></Sheet>;
    case 'print': return <Sheet {...common}><PrintBody /></Sheet>;
    case 'signature': return <Sheet {...common}><SignatureBody /></Sheet>;
    case 'settings': return <Sheet {...common} size="tall"><SettingsBody /></Sheet>;
    default: return null;
  }
}

import { OutlinePanel as PanelOutline } from '@/panels/OutlinePanel';
import { SearchPanel as PanelSearch } from '@/panels/SearchPanel';
import { AnnotationsPanel as PanelAnnotations } from '@/panels/AnnotationsPanel';
import { FormsPanel as PanelForms } from '@/panels/FormsPanel';
