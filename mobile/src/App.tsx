import { useEffect } from 'react';
import { useDoc } from '@/store/documentStore';
import { useUi } from '@/store/uiStore';
import { useAnn } from '@/store/annotationStore';
import { ViewerPane } from '@/viewer/ViewerPane';
import { ToastHost } from '@/ui/Toast';
import { AppBar, BottomNav, ContextBar, PageIndicator, SearchNav, ToolStrip } from '@/layout/Chrome';
import { Sheets } from '@/layout/Sheets';
import { PasswordSheet } from '@/layout/PasswordSheet';
import { Welcome } from '@/layout/Welcome';
import { Presentation } from '@/layout/Presentation';
import { checkMobileUpdate } from '@/core/updater';

export default function App() {
  const theme = useUi((s) => s.theme);
  const presenting = useUi((s) => s.presenting);
  const hidden = useUi((s) => s.chromeHidden);
  const hasDoc = useDoc((s) => !!s.pdf);
  const tool = useAnn((s) => s.tool);

  useEffect(() => {
    document.documentElement.dataset.theme = theme;
    document.querySelector('meta[name="theme-color"]')?.setAttribute('content', theme === 'dark' ? '#16181d' : '#ffffff');
  }, [theme]);

  useEffect(() => {
    let active = true;
    const timer = window.setTimeout(() => {
      void checkMobileUpdate().then((result) => {
        if (!active || result.status !== 'available') return;
        useUi.getState().toast(
          `Lumen PDF ${result.update.version} está disponible. Ábrelo en Más → Ajustes y soporte para actualizar.`,
          'info',
        );
      });
    }, 3500);
    return () => {
      active = false;
      window.clearTimeout(timer);
    };
  }, []);

  return (
    <div className="relative flex h-full flex-col overflow-hidden bg-bg" data-tool={tool}>
      {hasDoc ? (
        <>
          <AppBar />
          <div className="relative flex min-h-0 flex-1 flex-col">
            <ViewerPane />
            <ContextBar />
            <SearchNav />
            {!hidden && <PageIndicator />}
          </div>
          <ToolStrip />
          <BottomNav />
        </>
      ) : (
        <Welcome />
      )}
      <Sheets />
      <PasswordSheet />
      <ToastHost />
      {presenting && hasDoc && <Presentation />}
    </div>
  );
}
