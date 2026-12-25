import { useEffect, useState } from 'react';
import { ANNOTATION_COLORS } from '@/design/tokens';
import { toolById } from '@/design/navigation';
import { Icon } from '@/design/icons';
import { useAnn } from '@/store/annotationStore';
import { useDoc } from '@/store/documentStore';
import { useUi } from '@/store/uiStore';
import { getMetadata, type Metadata } from '@/core/pageOps';
import { saveMetadata } from '@/core/session';
import { Button } from '@/ui/Button';
import { Divider, Field, Slider, Switch } from '@/ui/Controls';

const WIDTH_TOOLS = ['ink', 'rect', 'ellipse', 'arrow'];
const OPACITY_TOOLS = ['highlight', 'underline', 'strike', 'ink', 'rect', 'ellipse'];

function Style() {
  const tool = useAnn((s) => s.tool);
  const selectedId = useAnn((s) => s.selectedId);
  const sel = useAnn((s) => s.items.find((a) => a.id === s.selectedId));
  const style = useAnn((s) => s.style);
  const setStyle = useAnn((s) => s.setStyle);
  const kind = sel ? sel.type : tool;
  const t = tool !== 'select' || !sel ? toolById(tool) : null;

  if (kind === 'signature') {
    return (
      <div className="space-y-3">
        <p className="text-sm text-fg-muted">{sel ? 'Arrastra la firma para moverla o usa la esquina para cambiar su tamaño.' : t?.hint}</p>
        <Button size="sm" icon="signature" onClick={() => useUi.getState().setDialog('signature')}>Cambiar firma…</Button>
        {selectedId && <Button variant="danger" size="sm" icon="trash" onClick={() => useAnn.getState().remove(selectedId)}>Eliminar</Button>}
      </div>
    );
  }
  if (kind === 'select' || kind === 'hand' || kind === 'eraser') {
    return <p className="text-sm text-fg-muted">{kind === 'select' ? 'Elige una herramienta o selecciona una anotación para editar su estilo.' : t?.hint}</p>;
  }
  return (
    <div className="space-y-4">
      <div className="flex items-center gap-2 text-sm">
        <Icon name={toolById(kind as never).icon} size={16} />
        <span className="font-medium">{sel ? 'Anotación seleccionada' : toolById(kind as never).label}</span>
      </div>
      <div>
        <span className="mb-1.5 block text-xs text-fg-muted">Color</span>
        <div className="grid grid-cols-8 gap-1.5">
          {ANNOTATION_COLORS.map((c) => (
            <button key={c.id} type="button" aria-label={c.label} title={c.label} onClick={() => setStyle({ color: c.value })} className={`h-6 w-6 rounded-full border transition-transform duration-fast hover:scale-110 ${style.color === c.value ? 'border-fg ring-2 ring-accent' : 'border-line-strong'}`} style={{ background: c.value }} />
          ))}
        </div>
      </div>
      {WIDTH_TOOLS.includes(kind) && <Slider label="Grosor" value={style.width} min={1} max={16} onChange={(v) => setStyle({ width: v })} format={(v) => `${v} pt`} />}
      {OPACITY_TOOLS.includes(kind) && <Slider label="Opacidad" value={style.opacity} min={0.1} max={1} step={0.05} onChange={(v) => setStyle({ opacity: v })} format={(v) => `${Math.round(v * 100)}%`} />}
      {kind === 'text' && <Slider label="Tamaño de texto" value={style.fontSize} min={8} max={72} onChange={(v) => setStyle({ fontSize: v })} format={(v) => `${v} pt`} />}
      {(kind === 'rect' || kind === 'ellipse') && <Switch label="Relleno" checked={style.fill} onChange={(v) => setStyle({ fill: v })} />}
      {selectedId && (
        <Button variant="danger" size="sm" icon="trash" onClick={() => useAnn.getState().remove(selectedId)}>Eliminar</Button>
      )}
    </div>
  );
}

function Info() {
  const bytes = useDoc((s) => s.bytes);
  const version = useDoc((s) => s.version);
  const encrypted = useDoc((s) => !!s.password);
  const [meta, setMeta] = useState<Metadata | null>(null);
  const [draft, setDraft] = useState<Metadata | null>(null);

  useEffect(() => {
    if (!bytes) return;
    let cancelled = false;
    getMetadata(bytes).then((m) => !cancelled && (setMeta(m), setDraft(m))).catch(() => !cancelled && setMeta(null));
    return () => {
      cancelled = true;
    };
  }, [version]); // eslint-disable-line react-hooks/exhaustive-deps

  if (!draft || !meta) return null;
  const changed = JSON.stringify(draft) !== JSON.stringify(meta);
  const f = (k: keyof Metadata, label: string) => (
    <Field label={label}>
      <input className="input" disabled={encrypted} value={draft[k]} onChange={(e) => setDraft({ ...draft, [k]: e.target.value })} />
    </Field>
  );
  return (
    <div className="space-y-3">
      {f('title', 'Título')}
      {f('author', 'Autor')}
      {f('subject', 'Asunto')}
      {f('keywords', 'Palabras clave')}
      <Button size="sm" variant="secondary" disabled={!changed || encrypted} onClick={() => void saveMetadata(draft)}>Guardar propiedades</Button>
    </div>
  );
}

export function PropertiesPanel() {
  return (
    <aside className="flex w-props shrink-0 animate-slide-in-right flex-col overflow-y-auto border-l border-line bg-surface">
      <section className="p-4">
        <h3 className="panel-title mb-3">Estilo</h3>
        <Style />
      </section>
      <Divider />
      <section className="p-4">
        <h3 className="panel-title mb-3">Documento</h3>
        <Info />
      </section>
    </aside>
  );
}
