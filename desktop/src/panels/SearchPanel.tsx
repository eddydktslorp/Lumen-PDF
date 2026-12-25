import { useEffect, useRef } from 'react';
import { searchDocument } from '@/core/search';
import { useDoc } from '@/store/documentStore';
import { useViewer } from '@/store/viewerStore';
import { Icon } from '@/design/icons';
import { IconButton } from '@/ui/Button';
import { EmptyHint, Spinner, Switch } from '@/ui/Controls';
import { getCommand } from '@/core/commands';

export function SearchPanel() {
  const pdf = useDoc((s) => s.pdf);
  const version = useDoc((s) => s.version);
  const { query, caseSensitive, wholeWord, hits, active, searching } = useViewer();
  const set = useViewer((s) => s.setSearch);
  const token = useRef({ cancelled: false });
  const input = useRef<HTMLInputElement>(null);

  useEffect(() => {
    const f = () => {
      input.current?.focus();
      input.current?.select();
    };
    f();
    window.addEventListener('lumen:focus-search', f);
    return () => window.removeEventListener('lumen:focus-search', f);
  }, []);

  // Búsqueda con retardo; se cancela al cambiar la consulta o el documento
  useEffect(() => {
    token.current.cancelled = true;
    if (!pdf || !query.trim()) {
      set({ hits: [], active: 0, searching: false });
      return;
    }
    const t = { cancelled: false };
    token.current = t;
    set({ searching: true });
    const id = setTimeout(async () => {
      const res = await searchDocument(pdf, query, { caseSensitive, wholeWord }, t, (partial) => !t.cancelled && set({ hits: partial }));
      if (t.cancelled) return;
      set({ hits: res, active: 0, searching: false });
      if (res.length) useViewer.getState().goTo(res[0].page + 1, res[0].rects[0]?.y ?? 0);
    }, 250);
    return () => {
      t.cancelled = true;
      clearTimeout(id);
    };
  }, [pdf, version, query, caseSensitive, wholeWord, set]);

  return (
    <div className="flex h-full flex-col">
      <div className="space-y-2 border-b border-line p-3">
        <div className="relative">
          <span className="pointer-events-none absolute left-2 top-1/2 -translate-y-1/2 text-fg-faint">
            <Icon name="search" size={15} />
          </span>
          <input
            ref={input}
            className="input pl-8"
            placeholder="Buscar en el documento"
            value={query}
            onChange={(e) => set({ query: e.target.value })}
            onKeyDown={(e) => {
              if (e.key === 'Enter') useViewer.getState().stepHit(e.shiftKey ? -1 : 1);
            }}
          />
        </div>
        <div className="flex items-center gap-2">
          <div className="flex-1 text-xs text-fg-muted">{searching ? <span className="flex items-center gap-2"><Spinner size={14} /> Buscando…</span> : query.trim() ? (hits.length ? `${active + 1} de ${hits.length}` : 'Sin resultados') : ''}</div>
          <IconButton icon="chevronUp" label="Resultado anterior" shortcut={getCommand('search.prev')!.shortcut} disabled={!hits.length} onClick={() => useViewer.getState().stepHit(-1)} />
          <IconButton icon="chevronDown" label="Siguiente resultado" shortcut={getCommand('search.next')!.shortcut} disabled={!hits.length} onClick={() => useViewer.getState().stepHit(1)} />
        </div>
        <Switch label="Distinguir mayúsculas" checked={caseSensitive} onChange={(v) => set({ caseSensitive: v })} />
        <Switch label="Palabra completa" checked={wholeWord} onChange={(v) => set({ wholeWord: v })} />
      </div>
      <div className="min-h-0 flex-1 overflow-y-auto p-2">
        {!query.trim() ? (
          <EmptyHint icon="search" title="Busca texto">Escribe para encontrar coincidencias en todas las páginas.</EmptyHint>
        ) : (
          hits.map((h, i) => (
            <button key={i} type="button" data-active={i === active} className="list-row flex-col items-start gap-0.5" onClick={() => { set({ active: i }); useViewer.getState().goTo(h.page + 1, h.rects[0]?.y ?? 0); }}>
              <span className="text-xs text-fg-faint">Página {h.page + 1}</span>
              <span className="line-clamp-2 text-sm">{h.snippet}</span>
            </button>
          ))
        )}
      </div>
    </div>
  );
}
