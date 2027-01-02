import { useEffect, useState } from 'react';
import { useDoc } from '@/store/documentStore';
import { useUi } from '@/store/uiStore';
import { useShortcuts } from '@/hooks/useShortcuts';
import { isDirty, openPath, openPicked, saveDocument } from '@/core/session';
import { readFileObject } from '@/core/fileio';
import { ViewerPane } from '@/viewer/ViewerPane';
import { ThumbnailsPanel } from '@/panels/ThumbnailsPanel';
import { OutlinePanel } from '@/panels/OutlinePanel';
import { SearchPanel } from '@/panels/SearchPanel';
import { AnnotationsPanel } from '@/panels/AnnotationsPanel';
import { FormsPanel } from '@/panels/FormsPanel';
import { panelById } from '@/design/navigation';
import { ToastHost } from '@/ui/Toast';
import { TitleBar } from '@/layout/TitleBar';
import { Toolbar } from '@/layout/Toolbar';
import { LeftRail } from '@/layout/LeftRail';
import { PropertiesPanel } from '@/layout/PropertiesPanel';
import { StatusBar } from '@/layout/StatusBar';
import { Welcome } from '@/layout/Welcome';
import { CommandPalette } from '@/layout/CommandPalette';
import { ShortcutsDialog } from '@/layout/ShortcutsDialog';
import { SignatureDialog } from '@/layout/SignatureDialog';
import { SplitDialog } from '@/layout/SplitDialog';
import { PasswordDialog } from '@/layout/PasswordDialog';
import { Presentation } from '@/layout/Presentation';
import { DefaultAppDialog } from '@/layout/DefaultAppDialog';
import { PrintDialog } from '@/layout/PrintDialog';
import { SettingsDialog } from '@/layout/SettingsDialog';
import { useUpdater } from '@/hooks/useUpdater';
import type { PanelId } from '@/types';

const PANEL_VIEW: Record<PanelId, () => JSX.Element> = {
  thumbnails: ThumbnailsPanel,
  outline: OutlinePanel,
  search: SearchPanel,
  annotations: AnnotationsPanel,
  forms: FormsPanel,
};

function LeftPanel() {
  const id = useUi((s) => s.leftPanel);
  if (!id) return null;
  const View = PANEL_VIEW[id];
  return (
    <section className="flex w-panel shrink-0 animate-slide-in-left flex-col border-r border-line bg-surface">
      <h2 className="panel-title flex h-9 shrink-0 items-center border-b border-line px-4">{panelById(id).label}</h2>
      <div className="min-h-0 flex-1"><View /></div>
    </section>
  );
}

export default function App() {
  const theme = useUi((s) => s.theme);
  const dialog = useUi((s) => s.dialog);
  const propsOpen = useUi((s) => s.propsOpen);
  const presenting = useUi((s) => s.presenting);
  const hasDoc = useDoc((s) => !!s.pdf);
  const [dragging, setDragging] = useState(false);
  const updater = useUpdater();

  useShortcuts();

  useEffect(() => {
    document.documentElement.dataset.theme = theme;
  }, [theme]);

  /* Aviso no intrusivo cuando hay una versión nueva; la instalación siempre es manual. */
  useEffect(() => {
    if (!updater.available) return;
    const timer = window.setTimeout(() => {
      void updater.check().then((next) => {
        if (next?.status === 'available') {
          useUi.getState().toast(`Lumen PDF ${next.latestVersion} está disponible. Ábrelo en Ajustes para actualizar.`, 'info');
        }
      });
    }, 3500);
    return () => window.clearTimeout(timer);
  }, [updater.check, updater.available]);

  /* Primera vez en Windows: preguntar si Lumen será el visor de PDF predeterminado */
  useEffect(() => {
    const api = window.lumen?.defaultApp;
    if (!api) return;
    api.status().then((s) => {
      if (s.supported && !s.isDefault && !s.asked) setTimeout(() => useUi.getState().setDialog('defaultApp'), 600);
    }).catch(() => undefined);
  }, []);

  useEffect(() => {
    const offOpen = window.lumen?.onOpenPath((p) => void openPath(p));
    const offSave = window.lumen?.onSaveAndClose(() => {
      void saveDocument(false).then((saved) => {
        if (saved) window.lumen?.closeAfterSave();
      });
    });
    const warn = (e: BeforeUnloadEvent) => {
      if (isDirty()) {
        e.preventDefault();
        e.returnValue = '';
      }
    };
    window.addEventListener('beforeunload', warn);
    return () => {
      offOpen?.();
      offSave?.();
      window.removeEventListener('beforeunload', warn);
    };
  }, []);

  const onDrop = async (e: React.DragEvent) => {
    e.preventDefault();
    setDragging(false);
    const f = Array.from(e.dataTransfer.files).find((x) => /pdf$/i.test(x.type) || /\.pdf$/i.test(x.name));
    if (f) await openPicked(await readFileObject(f));
  };

  return (
    <div
      className="relative flex h-full flex-col"
      onDragOver={(e) => {
        if (e.dataTransfer.types.includes('Files')) {
          e.preventDefault();
          setDragging(true);
        }
      }}
      onDragLeave={(e) => e.currentTarget === e.target && setDragging(false)}
      onDrop={onDrop}
    >
      <TitleBar />
      <Toolbar />
      <div className="flex min-h-0 flex-1">
        <LeftRail />
        {hasDoc ? (
          <>
            <LeftPanel />
            <ViewerPane />
            {propsOpen && <PropertiesPanel />}
          </>
        ) : (
          <Welcome />
        )}
      </div>
      <StatusBar />

      {dragging && (
        <div className="pointer-events-none absolute inset-0 z-modal grid place-items-center border-2 border-dashed border-accent bg-accent/10 text-md font-medium text-accent">Suelta el PDF para abrirlo</div>
      )}
      {dialog === 'palette' && <CommandPalette />}
      {dialog === 'shortcuts' && <ShortcutsDialog />}
      {dialog === 'signature' && <SignatureDialog />}
      {dialog === 'split' && <SplitDialog />}
      <PasswordDialog />
      {dialog === 'defaultApp' && <DefaultAppDialog />}
      {dialog === 'print' && <PrintDialog />}
      {dialog === 'settings' && <SettingsDialog />}
      <ToastHost />
      {presenting && hasDoc && <Presentation />}
    </div>
  );
}
