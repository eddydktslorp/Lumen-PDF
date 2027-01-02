import { Icon } from '@/design/icons';
import { Logo } from '@/design/Logo';
import { getCommand } from '@/core/commands';
import { formatShortcut } from '@/core/shortcuts';
import { openFromPicker, openPath } from '@/core/session';
import { useUi } from '@/store/uiStore';
import { useDoc } from '@/store/documentStore';
import { Button } from '@/ui/Button';
import { Spinner } from '@/ui/Controls';

export function Welcome() {
  const recents = useUi((s) => s.recents);
  const loading = useDoc((s) => s.loading);
  return (
    <div className="grid flex-1 place-items-center overflow-auto bg-canvas p-8">
      <div className="flex w-full max-w-md animate-fade-in flex-col items-center gap-6 text-center">
        <Logo size={88} className="rounded-full shadow-2" />
        <div>
          <h1 className="text-xl font-semibold">Lumen PDF</h1>
          <p className="mt-1 text-sm text-fg-muted">Visualiza, anota y edita tus PDF. Arrastra un archivo aquí o ábrelo desde el equipo.</p>
        </div>
        {loading ? (
          <Spinner size={24} />
        ) : (
          <Button variant="primary" icon="open" onClick={() => void openFromPicker()}>
            Abrir PDF <span className="kbd ml-1 border-white/30 bg-white/15 text-accent-fg">{formatShortcut(getCommand('file.open')!.shortcut!)}</span>
          </Button>
        )}
        {recents.length > 0 && window.lumen && (
          <div className="w-full text-left">
            <h2 className="panel-title mb-2">Recientes</h2>
            {recents.map((r) => (
              <button key={r.path} type="button" className="list-row" onClick={() => void openPath(r.path)}>
                <Icon name="file" size={15} />
                <span className="truncate">{r.name}</span>
              </button>
            ))}
          </div>
        )}
        <button
          type="button"
          className="studio-link text-xs text-fg-faint hover:text-fg-muted"
          onClick={() => void window.lumen?.openExternal('https://github.com/eddydktslorp')}
        >
          Por eddydktslorp
        </button>
      </div>
    </div>
  );
}
