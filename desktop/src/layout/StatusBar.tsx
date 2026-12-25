import { useDoc } from '@/store/documentStore';
import { useViewer } from '@/store/viewerStore';
import { useAnn } from '@/store/annotationStore';
import { toolById } from '@/design/navigation';
import { Icon } from '@/design/icons';
import { formatShortcut } from '@/core/shortcuts';

export function StatusBar() {
  const doc = useDoc((s) => s);
  const page = useViewer((s) => s.page);
  const scale = useViewer((s) => s.scale);
  const tool = useAnn((s) => s.tool);
  const count = useAnn((s) => s.items.length);
  const t = toolById(tool);

  return (
    <footer className="flex h-status shrink-0 items-center gap-4 border-t border-line bg-surface px-3 text-xs text-fg-muted">
      {doc.pdf ? (
        <>
          <span className="flex items-center gap-1.5 text-fg">
            <Icon name={t.icon} size={13} /> {t.label}
            {t.key && <span className="kbd">{formatShortcut(t.key)}</span>}
          </span>
          <span className="truncate">{t.hint}</span>
          <span className="flex-1" />
          {count > 0 && <span>{count} anotación(es) sin aplicar</span>}
          <span>Pág. {page} de {doc.numPages}</span>
          <span className="font-mono">{Math.round(scale * 100)}%</span>
        </>
      ) : (
        <span>Listo</span>
      )}
    </footer>
  );
}
