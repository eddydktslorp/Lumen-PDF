import { useUi } from '@/store/uiStore';
import { useDoc } from '@/store/documentStore';
import { useAnn } from '@/store/annotationStore';
import { COMMANDS, getCommand, isEnabled, runCommand } from '@/core/commands';
import { MENUS } from '@/design/navigation';
import { Logo } from '@/design/Logo';
import { IconButton } from '@/ui/Button';
import { PopMenu, type MenuEntry } from '@/ui/Menu';

/** Convierte ids de comandos del mapa de navegación en entradas de menú */
export function menuEntries(ids: string[]): MenuEntry[] {
  return ids.map((id) => {
    if (id === '-') return { separator: true };
    const c = getCommand(id)!;
    return { label: c.label, icon: c.icon, shortcut: c.shortcut, disabled: !isEnabled(c), onSelect: () => runCommand(id) };
  });
}

export function TitleBar() {
  const name = useDoc((s) => s.fileName);
  const dirty = useDoc((s) => s.dirty);
  const hasAnn = useAnn((s) => s.items.length > 0);
  const theme = useUi((s) => s.theme);
  // Se lee el estado del documento para que los menús recalculen "disabled" al cambiar
  useDoc((s) => s.pdf);
  useAnn((s) => s.past.length + s.future.length);

  return (
    <header className="app-drag flex h-titlebar shrink-0 items-center gap-1 border-b border-line bg-surface pl-3 pr-2">
      <div className="app-no-drag mr-2 flex items-center gap-2">
        <Logo size={24} />
        <span className="text-sm font-semibold">Lumen</span>
      </div>

      <nav className="app-no-drag flex items-center">
        {MENUS.map((m) => (
          <PopMenu key={m.id} trigger={m.label} items={menuEntries(m.items)} triggerClassName="btn btn-ghost btn-sm" />
        ))}
      </nav>

      <div className="flex min-w-0 flex-1 items-center justify-center px-3">
        {name && (
          <span className="flex max-w-full items-center gap-2 truncate text-sm text-fg-muted">
            <span className="truncate">{name}</span>
            {(dirty || hasAnn) && <span title="Cambios sin guardar" className="h-1.5 w-1.5 shrink-0 rounded-full bg-warning" />}
          </span>
        )}
      </div>

      <div className="app-no-drag flex items-center gap-0.5">
        <IconButton icon="command" label="Paleta de comandos" shortcut={getCommand('ui.palette')!.shortcut} onClick={() => runCommand('ui.palette')} />
        <IconButton icon={theme === 'dark' ? 'sun' : 'moon'} label="Cambiar tema" shortcut={getCommand('view.theme')!.shortcut} onClick={() => runCommand('view.theme')} />
      </div>
    </header>
  );
}

export { COMMANDS };
