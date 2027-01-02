import { useEffect, useState } from 'react';
import { BOTTOM_TABS, TOOL_GROUPS, TOOLS, type BottomTab } from '@/design/navigation';
import { Icon } from '@/design/icons';
import { Logo } from '@/design/Logo';
import { runCommand, getCommand, isEnabled } from '@/core/commands';
import { closeDocument } from '@/core/session';
import { markupFromSelection } from '@/viewer/useMarkup';
import { useAnn } from '@/store/annotationStore';
import { useDoc } from '@/store/documentStore';
import { useViewer } from '@/store/viewerStore';
import { useUi } from '@/store/uiStore';
import { IconButton } from '@/ui/Button';

/* ------------------------------ Barra superior ------------------------------ */
export function AppBar() {
  const name = useDoc((s) => s.fileName) ?? 'Documento';
  const hidden = useUi((s) => s.chromeHidden);
  const mode = useUi((s) => s.mode);
  const annUndo = useAnn((s) => s.past.length > 0);
  const docUndo = useDoc((s) => s.history.length > 0);
  const canUndo = annUndo || docUndo;
  const annDirty = useAnn((s) => s.items.length > 0);
  const docDirty = useDoc((s) => s.dirty);
  const dirty = annDirty || docDirty;
  return (
    <header className="shrink-0 overflow-hidden bg-surface transition-[height] duration-slow" style={{ height: hidden ? 0 : 'calc(var(--appbar-h) + var(--sat))', paddingTop: hidden ? 0 : 'var(--sat)' }}>
      <div className="flex h-appbar items-center gap-1 border-b border-line px-1">
        <IconButton icon="chevronLeft" label="Cerrar documento" onClick={closeDocument} />
        <button type="button" className="flex h-11 min-w-0 flex-1 flex-col justify-center px-1 text-left" onClick={() => useUi.getState().setDialog('info')}>
          <div className="truncate text-md font-semibold leading-tight">{name.replace(/\.pdf$/i, '')}</div>
          <div className="truncate text-xs text-fg-faint">{dirty ? 'Cambios sin guardar' : 'Lumen PDF'}</div>
        </button>
        {mode === 'edit' && <IconButton icon="undo" label="Deshacer" disabled={!canUndo} onClick={() => runCommand('edit.undo')} />}
        <IconButton icon="save" label="Guardar copia" active={dirty} onClick={() => runCommand('file.save')} />
        <IconButton icon="more" label="Más opciones" onClick={() => useUi.getState().setDialog('more')} />
      </div>
    </header>
  );
}

/* ------------------------------ Herramientas (modo Anotar) ------------------------------ */
export function ToolStrip() {
  const tool = useAnn((s) => s.tool);
  const color = useAnn((s) => s.style.color);
  const hint = TOOLS.find((t) => t.id === tool)?.hint;
  return (
    <div className="shrink-0 animate-slide-in-right border-t border-line bg-surface">
      {tool !== 'select' && <p className="truncate px-4 pt-2 text-xs text-fg-muted">{hint}</p>}
      <div className="flex h-toolstrip items-center gap-2 px-3">
        <button type="button" aria-label="Estilo" className="grid h-11 w-11 shrink-0 place-items-center rounded-full border border-line-strong bg-surface-2 active:scale-95" onClick={() => useUi.getState().setDialog('style')}>
          <span className="h-5 w-5 rounded-full border border-white/40" style={{ background: color }} />
        </button>
        <div className="no-scrollbar flex min-w-0 flex-1 items-center gap-2 overflow-x-auto overflow-y-hidden py-1">
          {TOOL_GROUPS.map((g, gi) => (
            <div key={g} className="flex shrink-0 items-center gap-2">
              {gi > 0 && <span className="h-5 w-px bg-line" />}
              {TOOLS.filter((t) => t.group === g).map((t) => (
                <button key={t.id} type="button" className="chip" data-active={tool === t.id} onClick={() => useAnn.getState().setTool(tool === t.id && t.id !== 'select' ? 'select' : t.id)}>
                  <Icon name={t.icon} size={17} />{t.label}
                </button>
              ))}
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

/* ------------------------------ Barra inferior ------------------------------ */
export function BottomNav() {
  const mode = useUi((s) => s.mode);
  const dialog = useUi((s) => s.dialog);
  const hidden = useUi((s) => s.chromeHidden);
  const active: BottomTab | null = dialog === 'thumbnails' ? 'pages' : dialog === 'search' ? 'search' : dialog ? null : mode;
  const go = (id: BottomTab) => {
    const ui = useUi.getState();
    if (id === 'read') {
      useAnn.getState().setTool('select');
      ui.setDialog(null);
      ui.setMode('read');
    } else if (id === 'edit') {
      ui.setDialog(null);
      ui.setMode('edit');
    } else ui.setDialog(id === 'pages' ? 'thumbnails' : 'search');
  };
  return (
    <nav className="shrink-0 overflow-hidden border-t border-line bg-surface transition-[height] duration-slow" style={{ height: hidden ? 0 : 'calc(var(--bottomnav-h) + var(--sab))', paddingBottom: hidden ? 0 : 'var(--sab)' }}>
      <div className="flex h-bottomnav">
        {BOTTOM_TABS.map((t) => (
          <button key={t.id} type="button" aria-current={active === t.id} onClick={() => go(t.id)} className={`flex flex-1 flex-col items-center justify-center gap-1 text-xs font-medium transition-colors active:bg-surface-2 ${active === t.id ? 'text-accent' : 'text-fg-muted'}`}>
            <span className={`grid h-7 w-14 place-items-center rounded-full transition-colors ${active === t.id ? 'bg-accent/20' : ''}`}><Icon name={t.icon} size={20} /></span>
            {t.label}
          </button>
        ))}
      </div>
    </nav>
  );
}

/* ------------------------------ Indicador de página ------------------------------ */
export function PageIndicator() {
  const page = useViewer((s) => s.page);
  const total = useDoc((s) => s.numPages);
  return (
    <button type="button" onClick={() => useUi.getState().setDialog('goto')} className="absolute bottom-3 left-1/2 z-sticky inline-flex min-h-[44px] -translate-x-1/2 items-center rounded-full border border-line bg-surface/90 px-4 py-2 font-mono text-sm shadow-2 backdrop-blur active:scale-95">
      {page} / {total}
    </button>
  );
}

/* ------------------------------ Barras contextuales ------------------------------ */
const pill = 'absolute left-1/2 z-sticky flex -translate-x-1/2 items-center gap-1 rounded-full border border-line bg-surface-2 p-1 shadow-3 animate-pop-in';
const pillBtn = 'flex h-11 items-center gap-1.5 rounded-full px-3 text-sm font-medium text-fg active:bg-surface-3 disabled:opacity-40';

/** Aparece al seleccionar texto (mantener pulsado): marcar o copiar. Y al seleccionar una anotación: editar/estilo/borrar. */
export function ContextBar() {
  const [hasText, setHasText] = useState(false);
  const selId = useAnn((s) => s.selectedId);
  const sel = useAnn((s) => s.items.find((a) => a.id === s.selectedId));
  const editing = useAnn((s) => s.editingId);
  const tool = useAnn((s) => s.tool);
  const sheetOpen = useUi((s) => !!s.dialog);

  useEffect(() => {
    let t = 0;
    const on = () => {
      window.clearTimeout(t);
      t = window.setTimeout(() => {
        const s = window.getSelection();
        setHasText(!!s && !s.isCollapsed && !!s.anchorNode?.parentElement?.closest('.textLayer'));
      }, 120);
    };
    document.addEventListener('selectionchange', on);
    return () => document.removeEventListener('selectionchange', on);
  }, []);

  const mark = (k: 'highlight' | 'underline' | 'strike') => {
    markupFromSelection(k);
    setHasText(false);
  };
  const copy = async () => {
    const txt = window.getSelection()?.toString() ?? '';
    try {
      await navigator.clipboard.writeText(txt);
    } catch {
      document.execCommand('copy');
    }
    window.getSelection()?.removeAllRanges();
    setHasText(false);
    useUi.getState().toast('Texto copiado', 'success');
  };

  if (sheetOpen) return null;
  if (hasText && tool === 'select')
    return (
      <div className={pill} style={{ top: 10 }}>
        <button className={pillBtn} onClick={() => mark('highlight')}><Icon name="highlight" size={17} />Resaltar</button>
        <button className={pillBtn} onClick={() => mark('underline')}><Icon name="underline" size={17} /></button>
        <button className={pillBtn} onClick={() => mark('strike')}><Icon name="strike" size={17} /></button>
        <button className={pillBtn} onClick={() => void copy()}><Icon name="copy" size={17} />Copiar</button>
      </div>
    );
  if (sel && selId && tool === 'select' && !editing)
    return (
      <div className={pill} style={{ top: 10 }}>
        {(sel.type === 'text' || sel.type === 'note') && <button className={pillBtn} onClick={() => useAnn.getState().startEditing(sel.id)}><Icon name="text" size={17} />Editar</button>}
        <button className={pillBtn} onClick={() => useUi.getState().setDialog('style')}><Icon name="pen" size={17} />Estilo</button>
        <button className={`${pillBtn} text-danger`} onClick={() => useAnn.getState().remove(sel.id)}><Icon name="trash" size={17} />Borrar</button>
      </div>
    );
  return null;
}

/** Navegación entre resultados cuando la hoja de búsqueda está cerrada */
export function SearchNav() {
  const hits = useViewer((s) => s.hits);
  const active = useViewer((s) => s.active);
  const dialog = useUi((s) => s.dialog);
  if (!hits.length || dialog === 'search') return null;
  return (
    <div className={pill} style={{ bottom: 56 }}>
      <button className={pillBtn} aria-label="Anterior" onClick={() => useViewer.getState().stepHit(-1)}><Icon name="chevronUp" size={18} /></button>
      <span className="min-w-[64px] text-center font-mono text-sm">{active + 1} / {hits.length}</span>
      <button className={pillBtn} aria-label="Siguiente" onClick={() => useViewer.getState().stepHit(1)}><Icon name="chevronDown" size={18} /></button>
      <button className={pillBtn} aria-label="Ver lista" onClick={() => useUi.getState().setDialog('search')}><Icon name="list" size={18} /></button>
      <button className={pillBtn} aria-label="Cerrar búsqueda" onClick={() => useViewer.getState().setSearch({ query: '', hits: [], active: 0 })}><Icon name="close" size={18} /></button>
    </div>
  );
}

export { Logo, getCommand, isEnabled };
