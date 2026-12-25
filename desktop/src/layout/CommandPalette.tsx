import { useEffect, useMemo, useRef, useState } from 'react';
import { COMMANDS, isEnabled, runCommand } from '@/core/commands';
import { formatShortcut } from '@/core/shortcuts';
import { useUi } from '@/store/uiStore';
import { Icon } from '@/design/icons';

export function CommandPalette() {
  const close = () => useUi.getState().setDialog(null);
  const [q, setQ] = useState('');
  const [i, setI] = useState(0);
  const list = useRef<HTMLDivElement>(null);

  const results = useMemo(() => {
    const n = q.trim().toLowerCase();
    return COMMANDS.filter((c) => !c.hidden && isEnabled(c) && (!n || `${c.label} ${c.group}`.toLowerCase().includes(n)));
  }, [q]);

  useEffect(() => setI(0), [q]);
  useEffect(() => {
    (list.current?.children[i] as HTMLElement | undefined)?.scrollIntoView({ block: 'nearest' });
  }, [i]);

  const run = (idx: number) => {
    const c = results[idx];
    if (!c) return;
    close();
    setTimeout(() => runCommand(c.id), 0);
  };

  return (
    <div className="fixed inset-0 z-modal flex items-start justify-center bg-black/55 pt-[14vh] animate-fade-in" onMouseDown={(e) => e.target === e.currentTarget && close()}>
      <div role="dialog" aria-label="Paleta de comandos" className="surface-card w-[560px] max-w-[92vw] animate-pop-in overflow-hidden">
        <div className="flex items-center gap-2 border-b border-line px-3">
          <Icon name="command" size={16} />
          <input
            autoFocus
            className="h-12 flex-1 bg-transparent text-md text-fg outline-none placeholder:text-fg-faint focus-visible:shadow-none"
            placeholder="Escribe un comando…"
            value={q}
            onChange={(e) => setQ(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'ArrowDown') (e.preventDefault(), setI((v) => Math.min(results.length - 1, v + 1)));
              else if (e.key === 'ArrowUp') (e.preventDefault(), setI((v) => Math.max(0, v - 1)));
              else if (e.key === 'Enter') run(i);
              else if (e.key === 'Escape') close();
            }}
          />
        </div>
        <div ref={list} className="max-h-[50vh] overflow-y-auto p-1.5">
          {results.length === 0 && <p className="px-3 py-6 text-center text-sm text-fg-muted">Sin resultados</p>}
          {results.map((c, idx) => (
            <button key={c.id} type="button" data-active={idx === i} className="list-row h-9" onMouseMove={() => setI(idx)} onClick={() => run(idx)}>
              <span className="grid w-5 place-items-center">{c.icon && <Icon name={c.icon} size={15} />}</span>
              <span className="flex-1 truncate text-fg">{c.label}</span>
              <span className="text-xs text-fg-faint">{c.group}</span>
              {c.shortcut && <span className="kbd">{formatShortcut(c.shortcut)}</span>}
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}
