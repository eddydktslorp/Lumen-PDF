import { useAnn } from '@/store/annotationStore';
import { useViewer } from '@/store/viewerStore';
import { Icon, type IconName } from '@/design/icons';
import { bbox } from '@/core/geometry';
import { IconButton } from '@/ui/Button';
import { EmptyHint } from '@/ui/Controls';
import type { Annotation } from '@/types';

const LABEL: Record<Annotation['type'], { name: string; icon: IconName }> = {
  highlight: { name: 'Resaltado', icon: 'highlight' },
  underline: { name: 'Subrayado', icon: 'underline' },
  strike: { name: 'Tachado', icon: 'strike' },
  ink: { name: 'Dibujo', icon: 'pen' },
  rect: { name: 'Rectángulo', icon: 'rect' },
  ellipse: { name: 'Elipse', icon: 'ellipse' },
  arrow: { name: 'Flecha', icon: 'arrow' },
  text: { name: 'Texto', icon: 'text' },
  note: { name: 'Nota', icon: 'note' },
  signature: { name: 'Firma', icon: 'signature' },
};

export function AnnotationsPanel() {
  const items = useAnn((s) => s.items);
  const selectedId = useAnn((s) => s.selectedId);
  const sorted = [...items].sort((a, b) => a.page - b.page || bbox(a).y - bbox(b).y);

  if (!sorted.length) return <EmptyHint icon="comment" title="Sin anotaciones">Usa la barra de herramientas para resaltar, dibujar o añadir notas. Se aplican al PDF al guardar.</EmptyHint>;

  return (
    <div className="h-full overflow-y-auto p-2">
      {sorted.map((a) => {
        const l = LABEL[a.type];
        const text = 'text' in a ? a.text : '';
        return (
          <div key={a.id} className="group flex items-center">
            <button
              type="button"
              data-active={a.id === selectedId}
              className="list-row min-w-0 flex-1"
              onClick={() => {
                useAnn.getState().setTool('select');
                useAnn.getState().select(a.id);
                useViewer.getState().goTo(a.page + 1, bbox(a).y);
              }}
            >
              <span className="grid h-6 w-6 shrink-0 place-items-center rounded" style={{ background: a.color, color: '#111' }}>
                <Icon name={l.icon} size={13} />
              </span>
              <span className="min-w-0 flex-1">
                <span className="block truncate text-sm text-fg">{text || l.name}</span>
                <span className="block text-xs text-fg-faint">Página {a.page + 1}</span>
              </span>
            </button>
            <span className="opacity-0 transition-opacity duration-fast group-hover:opacity-100">
              <IconButton icon="trash" label="Eliminar" onClick={() => useAnn.getState().remove(a.id)} />
            </span>
          </div>
        );
      })}
    </div>
  );
}
