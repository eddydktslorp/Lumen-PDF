import { Logo } from '@/design/Logo';
import { openFromPicker } from '@/core/session';
import { useDoc } from '@/store/documentStore';
import { useUi } from '@/store/uiStore';
import { Button } from '@/ui/Button';
import { Spinner } from '@/ui/Controls';
import { openExternalUrl } from '@/core/updater';

export function Welcome() {
  const loading = useDoc((s) => s.loading);
  const theme = useUi((s) => s.theme);
  return (
    <div className="flex flex-1 flex-col items-center justify-center gap-8 overflow-auto bg-canvas px-8 pad-top pad-bottom">
      <div className="flex animate-fade-in flex-col items-center gap-5 text-center">
        <Logo size={112} className="rounded-full shadow-3" />
        <div>
          <h1 className="text-xl font-semibold">Lumen PDF</h1>
          <p className="mt-2 max-w-xs text-base text-fg-muted">Lee, anota, firma e imprime tus PDF. También puedes abrir uno desde cualquier app con “Compartir”.</p>
        </div>
      </div>
      {loading ? <Spinner size={28} /> : <Button variant="primary" icon="open" className="h-14 w-full max-w-xs text-md" onClick={() => void openFromPicker()}>Abrir PDF</Button>}
      <div className="flex flex-col items-center gap-2">
        <button type="button" className="min-h-[44px] rounded-md px-3 text-sm text-fg-faint active:text-fg" onClick={() => useUi.getState().toggleTheme()}>Tema: {theme === 'dark' ? 'oscuro' : 'claro'} · cambiar</button>
        <button
          type="button"
          className="studio-link min-h-[44px] px-2 text-sm"
          onClick={() => void openExternalUrl('https://github.com/eddydktslorp').catch(() => undefined)}
        >
          Por eddydktslorp
        </button>
      </div>
    </div>
  );
}
