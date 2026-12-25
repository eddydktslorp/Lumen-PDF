import { COMMANDS } from '@/core/commands';
import { formatShortcut } from '@/core/shortcuts';
import { useUi } from '@/store/uiStore';
import { Modal } from '@/ui/Modal';

export function ShortcutsDialog() {
  const groups = new Map<string, typeof COMMANDS>();
  for (const c of COMMANDS) {
    if (!c.shortcut || c.hidden) continue;
    groups.set(c.group, [...(groups.get(c.group) ?? []), c]);
  }
  return (
    <Modal title="Atajos de teclado" width={720} onClose={() => useUi.getState().setDialog(null)}>
      <div className="grid gap-6 sm:grid-cols-2">
        {[...groups].map(([g, cmds]) => (
          <section key={g}>
            <h3 className="panel-title mb-2">{g}</h3>
            <ul className="space-y-1">
              {cmds.map((c) => (
                <li key={c.id} className="flex items-center justify-between gap-3 text-sm">
                  <span className="text-fg-muted">{c.label}</span>
                  <span className="kbd shrink-0">{formatShortcut(c.shortcut!)}</span>
                </li>
              ))}
            </ul>
          </section>
        ))}
      </div>
    </Modal>
  );
}
