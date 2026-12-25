import { App } from '@capacitor/app';
import { StatusBar, Style } from '@capacitor/status-bar';
import { SplashScreen } from '@capacitor/splash-screen';
import { isNative, LumenNative } from './native';
import { readUri } from './fileio';
import { onAppResumed, setExternal } from './external';
import { openPicked, isDirty, closeDocument } from './session';
import { useUi } from '@/store/uiStore';
import { useDoc } from '@/store/documentStore';
import { useAnn } from '@/store/annotationStore';
import { useViewer } from '@/store/viewerStore';

/* Ciclo de vida en Android: PDFs recibidos desde otras apps, botón Atrás, barra de estado. */

async function openFromUri(uri: string, name?: string) {
  try {
    useDoc.setState({ loading: true });
    let n = name;
    if (!n) n = (await LumenNative.describeUri({ uri }).catch(() => ({ name: undefined }))).name;
    await openPicked(await readUri(uri, n));
    setExternal(true);
  } catch (e) {
    useUi.getState().toast('No se pudo abrir el archivo: ' + ((e as Error).message || 'error'), 'error');
  } finally {
    useDoc.setState({ loading: false });
  }
}

/** Cierra lo más "superficial" primero: edición → hoja → selección → herramienta → modo → documento → app */
export function handleBack(): boolean {
  const ui = useUi.getState();
  const ann = useAnn.getState();
  if (ui.presenting) return ui.stopPresenting(), true;
  if (ann.editingId) return ann.finishEditing(ann.editingId), true;
  if (ui.dialog) return ui.setDialog(null), true;
  if (ann.selectedId) return ann.select(null), true;
  if (ann.tool !== 'select') return ann.setTool('select'), true;
  if (ui.mode === 'edit') return ui.setMode('read'), true;
  if (useViewer.getState().hits.length) return useViewer.getState().setSearch({ query: '', hits: [], active: 0 }), true;
  if (useDoc.getState().pdf) return closeDocument(), true;
  return false;
}

export async function initNative() {
  if (!isNative()) return;
  // Botón Atrás del sistema y gesto de volver
  App.addListener('backButton', () => {
    if (!handleBack()) void App.exitApp();
  });
  // PDF abierto desde el explorador, WhatsApp, Drive, el correo…
  App.addListener('appUrlOpen', (e) => void openFromUri(e.url));
  try {
    const launch = await App.getLaunchUrl();
    if (launch?.url) await openFromUri(launch.url);
  } catch {
    /* sin archivo de arranque */
  }
  const sync = () => {
    const dark = useUi.getState().theme === 'dark';
    StatusBar.setStyle({ style: dark ? Style.Dark : Style.Light }).catch(() => undefined);
    StatusBar.setBackgroundColor({ color: dark ? '#16181d' : '#ffffff' }).catch(() => undefined);
  };
  sync();
  useUi.subscribe((s, p) => s.theme !== p.theme && sync());
  App.addListener('appStateChange', (s) => s.isActive && onAppResumed());
  // Aviso de cambios sin guardar al enviar la app a segundo plano
  App.addListener('pause', () => {
    if (isDirty()) useUi.getState().toast('Tienes cambios sin guardar', 'info');
  });
  await SplashScreen.hide().catch(() => undefined);
}
