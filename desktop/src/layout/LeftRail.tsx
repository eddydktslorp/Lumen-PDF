import { PANELS } from '@/design/navigation';
import { getCommand, isEnabled, runCommand } from '@/core/commands';
import { useUi } from '@/store/uiStore';
import { useDoc } from '@/store/documentStore';
import { useAnn } from '@/store/annotationStore';
import { IconButton } from '@/ui/Button';

/** Barra vertical de paneles: misma lista, mismos nombres y atajos que el menú y la paleta */
export function LeftRail() {
  const active = useUi((s) => s.leftPanel);
  const hasDoc = useDoc((s) => !!s.pdf);
  const annCount = useAnn((s) => s.items.length);
  return (
    <aside className="flex w-rail shrink-0 flex-col items-center gap-1 border-r border-line bg-surface py-2">
      {PANELS.map((p) => {
        const c = getCommand(`panel.${p.id}`)!;
        return (
          <div key={p.id} className="relative">
            <IconButton icon={p.icon} label={p.label} shortcut={c.shortcut} side="right" active={active === p.id} disabled={!hasDoc || !isEnabled(c)} onClick={() => runCommand(c.id)} />
            {p.id === 'annotations' && annCount > 0 && (
              <span className="pointer-events-none absolute -right-0.5 -top-0.5 grid h-4 min-w-4 place-items-center rounded-full bg-accent px-1 text-[10px] font-semibold text-accent-fg">{annCount}</span>
            )}
          </div>
        );
      })}
      <div className="flex-1" />
      <IconButton icon="keyboard" label="Atajos de teclado" shortcut={getCommand('ui.shortcuts')!.shortcut} side="right" onClick={() => runCommand('ui.shortcuts')} />
    </aside>
  );
}
