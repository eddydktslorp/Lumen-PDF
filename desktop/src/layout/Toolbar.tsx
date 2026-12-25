import { useEffect, useRef, useState } from 'react';
import { TOOLS, TOOL_GROUPS, ZOOM_PRESETS } from '@/design/navigation';
import { getCommand, isEnabled, runCommand } from '@/core/commands';
import { useDoc } from '@/store/documentStore';
import { useViewer } from '@/store/viewerStore';
import { useAnn } from '@/store/annotationStore';
import { IconButton } from '@/ui/Button';
import { Divider } from '@/ui/Controls';
import { PopMenu } from '@/ui/Menu';
import type { IconName } from '@/design/icons';

function CmdButton({ id, icon, active }: { id: string; icon?: IconName; active?: boolean }) {
  const c = getCommand(id)!;
  return <IconButton icon={icon ?? c.icon!} label={c.label} shortcut={c.shortcut} active={active} disabled={!isEnabled(c)} onClick={() => runCommand(id)} />;
}

function PageNumber() {
  const page = useViewer((s) => s.page);
  const total = useDoc((s) => s.numPages);
  const [text, setText] = useState(String(page));
  const ref = useRef<HTMLInputElement>(null);
  useEffect(() => setText(String(page)), [page]);
  useEffect(() => {
    const f = () => ref.current?.select() ?? ref.current?.focus();
    window.addEventListener('lumen:focus-page', f);
    return () => window.removeEventListener('lumen:focus-page', f);
  }, []);
  const commit = () => {
    const n = parseInt(text, 10);
    if (Number.isFinite(n)) useViewer.getState().goTo(n);
    else setText(String(page));
  };
  return (
    <div className="flex items-center gap-1.5 text-sm text-fg-muted">
      <input
        ref={ref}
        aria-label="Número de página"
        className="input h-7 w-12 px-1 text-center"
        value={text}
        disabled={!total}
        onChange={(e) => setText(e.target.value.replace(/\D/g, ''))}
        onFocus={(e) => e.currentTarget.select()}
        onBlur={commit}
        onKeyDown={(e) => {
          if (e.key === 'Enter') {
            commit();
            e.currentTarget.blur();
          }
        }}
      />
      <span>/ {total || '–'}</span>
    </div>
  );
}

function ZoomControl() {
  const scale = useViewer((s) => s.scale);
  const setScale = useViewer((s) => s.setScale);
  const hasDoc = useDoc((s) => !!s.pdf);
  return (
    <div className="flex items-center">
      <CmdButton id="view.zoomOut" />
      <PopMenu
        label="Nivel de zoom"
        trigger={<span className="w-12 text-center font-mono text-xs">{Math.round(scale * 100)}%</span>}
        triggerClassName="btn btn-ghost btn-sm px-1 disabled:opacity-40"
        items={[
          ...ZOOM_PRESETS.map((z) => ({ label: `${Math.round(z * 100)}%`, checked: Math.abs(scale - z) < 0.005, onSelect: () => setScale(z) })),
          { separator: true },
          { label: 'Ajustar al ancho', icon: 'fitWidth' as const, shortcut: getCommand('view.fitWidth')!.shortcut, onSelect: () => runCommand('view.fitWidth') },
          { label: 'Ajustar a la página', icon: 'fitPage' as const, shortcut: getCommand('view.fitPage')!.shortcut, onSelect: () => runCommand('view.fitPage') },
        ]}
      />
      <CmdButton id="view.zoomIn" />
      <CmdButton id="view.fitWidth" active={useViewer((s) => s.fit) === 'width'} />
      {hasDoc && <span className="sr-only">zoom</span>}
    </div>
  );
}

export function Toolbar() {
  const tool = useAnn((s) => s.tool);
  const setTool = useAnn((s) => s.setTool);
  const hasDoc = useDoc((s) => !!s.pdf);
  useAnn((s) => s.past.length + s.future.length);
  useDoc((s) => s.history.length + s.future.length);
  const page = useViewer((s) => s.page);
  const total = useDoc((s) => s.numPages);

  return (
    <div className="no-scrollbar flex h-toolbar shrink-0 items-center gap-1 overflow-x-auto overflow-y-hidden border-b border-line bg-surface px-2">
      <CmdButton id="file.open" />
      <CmdButton id="file.save" />
      <CmdButton id="file.print" />
      <Divider vertical />
      <CmdButton id="edit.undo" />
      <CmdButton id="edit.redo" />
      <Divider vertical />

      {TOOL_GROUPS.map((g, gi) => (
        <div key={g} className="flex items-center gap-0.5">
          {gi > 0 && <Divider vertical />}
          {TOOLS.filter((t) => t.group === g).map((t) => (
            <IconButton key={t.id} icon={t.icon} label={t.label} shortcut={t.key} active={tool === t.id} disabled={!hasDoc} onClick={() => setTool(t.id)} />
          ))}
        </div>
      ))}

      <div className="flex-1" />

      <div className="flex items-center gap-1">
        <IconButton icon="chevronLeft" label="Página anterior" shortcut={getCommand('nav.prev')!.shortcut} disabled={!hasDoc || page <= 1} onClick={() => runCommand('nav.prev')} />
        <PageNumber />
        <IconButton icon="chevronRight" label="Página siguiente" shortcut={getCommand('nav.next')!.shortcut} disabled={!hasDoc || page >= total} onClick={() => runCommand('nav.next')} />
      </div>
      <Divider vertical />
      <ZoomControl />
      <Divider vertical />
      <CmdButton id="view.present" />
      <CmdButton id="view.props" active={false} />
    </div>
  );
}
