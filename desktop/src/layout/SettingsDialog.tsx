import { useEffect, useState } from 'react';
import qrImage from '@/assets/apoyo-qr.png';
import { Icon } from '@/design/icons';
import { useStudio } from '@/design/StudioProvider';
import { useUpdater } from '@/hooks/useUpdater';
import { useAnn } from '@/store/annotationStore';
import { useDoc } from '@/store/documentStore';
import { useUi } from '@/store/uiStore';
import { Button } from '@/ui/Button';
import { Modal } from '@/ui/Modal';
import type { AutoStartState } from '@/core/fileio';

const KOFI_URL = 'https://ko-fi.com/eddydktslorp';
const AUTHOR_URL = 'https://github.com/eddydktslorp';

function formatBytes(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return '';
  if (bytes >= 1024 * 1024) return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
  return `${Math.max(1, Math.round(bytes / 1024))} KB`;
}

function statusText(state: ReturnType<typeof useUpdater>['state'], dirty: boolean): string {
  switch (state.status) {
    case 'checking':
      return 'Buscando una versión nueva en GitHub…';
    case 'up-to-date':
      return `Estás al día: tienes la versión ${state.currentVersion}.`;
    case 'available':
      return `Hay una versión nueva: Lumen PDF ${state.latestVersion}.`;
    case 'downloading':
      return `Descargando Lumen PDF ${state.latestVersion}… ${state.progress ?? 0} %`;
    case 'downloaded':
      return dirty
        ? 'La actualización está lista, pero hay cambios sin guardar. Guarda tu documento antes de instalar.'
        : `Lumen PDF ${state.latestVersion} está descargada y verificada. Instálala cuando quieras.`;
    case 'installing':
      return 'Preparando la instalación. Lumen PDF se cerrará y volverá a abrirse en unos segundos.';
    case 'error':
      return state.error ?? 'No se pudo comprobar la actualización.';
    default:
      return 'Comprueba si hay una versión nueva. Solo se descarga y se instala tras tu confirmación.';
  }
}

export function SettingsDialog() {
  const close = () => useUi.getState().setDialog(null);
  const theme = useUi((s) => s.theme);
  const setTheme = useUi((s) => s.setTheme);
  const ui = useUi.getState();
  const studio = useStudio();
  const updater = useUpdater();
  const dirty = useDoc((s) => s.dirty) || useAnn((s) => s.items.length > 0);
  const [qrPath, setQrPath] = useState<string | null>(null);
  const [qrError, setQrError] = useState<string | null>(null);
  const [qrBusy, setQrBusy] = useState(false);
  const state = updater.state;
  const [autoStart, setAutoStart] = useState<AutoStartState>({ supported: false, enabled: false, hidden: false });
  const [autoStartBusy, setAutoStartBusy] = useState(false);

  useEffect(() => {
    let alive = true;
    if (!window.lumen) return;
    window.lumen.autoStart.get()
      .then((next) => { if (alive) setAutoStart(next); })
      .catch(() => { /* sin puente nativo: el interruptor queda desactivado */ });
    return () => { alive = false; };
  }, []);

  const changeAutoStart = async (enabled: boolean, hidden: boolean) => {
    setAutoStartBusy(true);
    try {
      const next = await window.lumen?.autoStart.set({ enabled, hidden });
      if (next) setAutoStart(next);
    } catch (error) {
      ui.toast(error instanceof Error ? error.message : 'No se pudo cambiar el inicio automático.', 'error');
    } finally {
      setAutoStartBusy(false);
    }
  };

  const openExternal = async (url: string) => {
    if (window.lumen?.openExternal) {
      await window.lumen.openExternal(url);
    } else {
      window.open(url, '_blank', 'noopener,noreferrer');
    }
  };

  const check = async () => {
    const next = await updater.check();
    if (next?.status === 'up-to-date') ui.toast('Estás al día. No hay actualizaciones disponibles.', 'success');
    if (next?.status === 'available') ui.toast(`Lumen PDF ${next.latestVersion} está disponible.`, 'info');
    if (next?.status === 'error' && next.error) ui.toast(next.error, 'error');
  };

  const download = async () => {
    const next = await updater.download();
    if (next?.status === 'downloaded') ui.toast('Actualización descargada y verificada.', 'success');
    else if (next?.error) ui.toast(next.error, 'error');
  };

  const install = async () => {
    const result = await updater.install();
    if (!result.ok && result.error) ui.toast(result.error, 'error');
  };

  const downloadQr = async () => {
    setQrBusy(true);
    setQrError(null);
    setQrPath(null);
    try {
      const response = await fetch(qrImage);
      if (!response.ok) throw new Error('No se pudo cargar el código QR.');
      const bytes = new Uint8Array(await response.arrayBuffer());
      if (window.lumen) {
        const saved = await window.lumen.saveDownload('apoyo-lumen-qr.png', bytes);
        setQrPath(saved);
        ui.toast(`QR guardado en ${saved}`, 'success');
      } else {
        const blobUrl = URL.createObjectURL(new Blob([bytes as BlobPart], { type: 'image/png' }));
        const anchor = document.createElement('a');
        anchor.href = blobUrl;
        anchor.download = 'apoyo-lumen-qr.png';
        anchor.click();
        setTimeout(() => URL.revokeObjectURL(blobUrl), 10_000);
        setQrPath('tu carpeta de Descargas');
        ui.toast('QR descargado.', 'success');
      }
    } catch (error) {
      const message = error instanceof Error ? error.message : 'No se pudo guardar el código QR.';
      setQrError(message);
      ui.toast(message, 'error');
    } finally {
      setQrBusy(false);
    }
  };

  const busyCheck = state.status === 'checking' || state.status === 'downloading' || state.status === 'installing';
  const showProgress = state.status === 'downloading';
  const latest = state.latestVersion ?? '';
  const statusIsError = state.status === 'error';
  const statusMessage = statusText(state, dirty);

  return (
    <Modal title="Ajustes" onClose={close} width={700}>
      <div className="studio-ui space-y-5">
        <section aria-labelledby="settings-appearance">
          <h3 id="settings-appearance" className="studio-heading mb-2 text-md font-semibold">Apariencia</h3>
          <div className="studio-card flex flex-wrap items-center justify-between gap-3">
            <div>
              <p className="text-sm font-medium">Tema de la interfaz</p>
              <p className="mt-0.5 text-xs text-fg-muted">Elige cómo se ven los paneles de Lumen en tu escritorio.</p>
            </div>
            <div role="group" aria-label="Tema de la interfaz" className="flex items-center gap-1 rounded-lg bg-surface-3 p-1">
              <Button
                size="sm"
                variant={theme === 'light' ? 'primary' : 'ghost'}
                icon="sun"
                aria-pressed={theme === 'light'}
                onClick={() => setTheme('light')}
              >
                Claro
              </Button>
              <Button
                size="sm"
                variant={theme === 'dark' ? 'primary' : 'ghost'}
                icon="moon"
                aria-pressed={theme === 'dark'}
                onClick={() => setTheme('dark')}
              >
                Oscuro
              </Button>
            </div>
          </div>
        </section>

        <section aria-labelledby="settings-startup">
          <h3 id="settings-startup" className="studio-heading mb-2 text-md font-semibold">Inicio</h3>
          <div className="studio-card space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <p className="text-sm font-medium">Iniciar Lumen al encender el equipo</p>
                <p className="mt-0.5 text-xs text-fg-muted">Opcional y desactivado por defecto. Abre Lumen con tu sesión de Windows.</p>
              </div>
              <button
                type="button"
                role="switch"
                aria-label="Iniciar Lumen al encender el equipo"
                aria-checked={autoStart.enabled}
                disabled={!autoStart.supported || autoStartBusy}
                onClick={() => void changeAutoStart(!autoStart.enabled, autoStart.hidden)}
                className={`relative inline-flex h-11 w-12 shrink-0 items-center rounded-full border border-line p-1 transition-colors disabled:opacity-40 ${autoStart.enabled ? 'bg-accent' : 'bg-surface-3'}`}
              >
                <span className={`block h-8 w-8 rounded-full bg-white shadow transition-transform ${autoStart.enabled ? 'translate-x-2' : 'translate-x-0'}`} />
              </button>
            </div>
            <div className="flex flex-wrap items-center justify-between gap-3 border-t border-line pt-4">
              <div>
                <p className="text-sm font-medium">Abrir en la bandeja al iniciar</p>
                <p className="mt-0.5 text-xs text-fg-muted">Con el inicio automático activo, Lumen arranca oculto y puedes abrirlo desde la bandeja del sistema.</p>
              </div>
              <button
                type="button"
                role="switch"
                aria-label="Abrir en la bandeja al iniciar"
                aria-checked={autoStart.hidden}
                disabled={!autoStart.supported || !autoStart.enabled || autoStartBusy}
                onClick={() => void changeAutoStart(true, !autoStart.hidden)}
                className={`relative inline-flex h-11 w-12 shrink-0 items-center rounded-full border border-line p-1 transition-colors disabled:opacity-40 ${autoStart.hidden ? 'bg-accent' : 'bg-surface-3'}`}
              >
                <span className={`block h-8 w-8 rounded-full bg-white shadow transition-transform ${autoStart.hidden ? 'translate-x-2' : 'translate-x-0'}`} />
              </button>
            </div>
            {!autoStart.supported && (
              <p className="text-xs text-fg-muted">El inicio automático está disponible en la app empaquetada para Windows.</p>
            )}
          </div>
        </section>

        <section aria-labelledby="settings-updates">
          <h3 id="settings-updates" className="studio-heading mb-2 text-md font-semibold">Actualizaciones</h3>
          <div className="studio-card">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <p className="text-sm font-medium">Lumen PDF {state.currentVersion || '1.0.0'}</p>
                <p className="mt-0.5 text-xs text-fg-muted">Versión instalada · Windows x64 (portable)</p>
              </div>
              <div className="flex flex-wrap gap-2">
                {state.status === 'available' && (
                  <Button variant="primary" icon="download" onClick={() => void download()}>
                    Descargar {formatBytes(state.size) && `(${formatBytes(state.size)})`}
                  </Button>
                )}
                {state.status === 'downloaded' || state.status === 'installing' ? (
                  <Button
                    variant="primary"
                    icon="refresh"
                    disabled={dirty || state.status === 'installing'}
                    onClick={() => void install()}
                  >
                    {state.status === 'installing' ? 'Instalando…' : 'Instalar y reiniciar'}
                  </Button>
                ) : (
                  <Button variant="secondary" icon="refresh" disabled={busyCheck || !updater.available} onClick={() => void check()}>
                    {state.status === 'checking' ? 'Buscando…' : 'Buscar actualizaciones'}
                  </Button>
                )}
              </div>
            </div>

            <p
              role={statusIsError ? 'alert' : 'status'}
              aria-live="polite"
              className={`mt-3 text-xs leading-relaxed ${statusIsError ? 'text-danger' : state.status === 'available' || state.status === 'downloaded' ? 'text-success' : 'text-fg-muted'}`}
            >
              {statusMessage}
            </p>

            {showProgress && (
              <div
                role="progressbar"
                aria-label="Progreso de descarga de la actualización"
                aria-valuemin={0}
                aria-valuemax={100}
                aria-valuenow={state.progress ?? 0}
                className="mt-2 h-2 overflow-hidden rounded-full bg-surface-3"
              >
                <div className="h-full rounded-full bg-accent transition-[width]" style={{ width: `${state.progress ?? 0}%` }} />
              </div>
            )}

            {state.error && state.status === 'available' && (
              <p role="alert" className="mt-2 text-xs leading-relaxed text-danger">{state.error}</p>
            )}

            {latest && state.notes && state.status !== 'up-to-date' && (
              <div className="mt-3 border-t border-line pt-3">
                <p className="studio-kicker mb-1">Novedades de la versión {latest}</p>
                <p className="whitespace-pre-line text-xs leading-relaxed text-fg-muted">{state.notes}</p>
              </div>
            )}

            <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-2 border-t border-line pt-3 text-[11px] text-fg-muted">
              {state.releaseUrl && (
                <button type="button" className="studio-link" onClick={() => void openExternal(state.releaseUrl)}>
                  Ver la release en GitHub <Icon name="external" size={12} />
                </button>
              )}
              <span>La app consulta al iniciar y cuando lo pides; nunca se descarga ni se instala sin tu clic.</span>
            </div>
            <p className="mt-2 text-[11px] leading-relaxed text-fg-faint">
              La descarga se verifica con SHA-256 y el verificador local <code className="font-mono">lumen-core</code>. Si no usas Windows x64, consulta
              los archivos publicados en GitHub Releases. En Android, Lumen comprueba la versión y te lleva al APK correspondiente.
            </p>
          </div>
        </section>

        <section aria-labelledby="settings-privacy">
          <h3 id="settings-privacy" className="studio-heading mb-2 text-md font-semibold">Privacidad y datos</h3>
          <div className="studio-card text-xs leading-relaxed text-fg-muted">
            <p>
              Lumen PDF no tiene cuentas, anuncios ni telemetría. Tus documentos se procesan en este equipo y no se suben a un servidor.
              La única conexión de red de la app es esta comprobación de actualizaciones a GitHub (al iniciar o cuando la pides); el texto del PDF no se envía.
            </p>
            <p className="mt-2">
              Tus preferencias y la lista de archivos recientes se guardan solo en tu equipo. Al desinstalar la app, elimina su carpeta de datos para borrarlos.
            </p>
          </div>
        </section>

        <section aria-labelledby="settings-support">
          <h3 id="settings-support" className="studio-heading mb-2 text-md font-semibold">Apoyar el proyecto</h3>
          <div className="studio-card flex flex-col gap-4 sm:flex-row">
            <img
              src={qrImage}
              alt="Código QR de Yape para apoyar el desarrollo de Lumen PDF"
              className="h-44 w-44 shrink-0 self-center rounded-lg border border-line bg-white p-2 sm:self-start"
            />
            <div className="min-w-0 flex-1">
              <p className="text-sm leading-relaxed text-fg">
                Lumen PDF es gratuito y de código abierto. Si te resulta útil, puedes apoyar su desarrollo con Ko-fi;
                desde Perú también puedes escanear este QR de Yape.
              </p>
              <div className="mt-3 flex flex-wrap gap-2">
                <Button variant="primary" icon="heart" onClick={() => void openExternal(KOFI_URL)}>
                  Apoyar en Ko-fi
                </Button>
                <Button variant="secondary" icon="download" disabled={qrBusy} onClick={() => void downloadQr()}>
                  {qrBusy ? 'Guardando QR…' : 'Descargar QR'}
                </Button>
              </div>
              {qrPath && <p role="status" className="mt-2 break-all text-xs text-success">QR guardado en {qrPath}</p>}
              {qrError && <p role="alert" className="mt-2 text-xs text-danger">{qrError}</p>}
              <p className="mt-3 text-[11px] leading-relaxed text-fg-faint">
                Apoyar es completamente opcional y no desbloquea funciones distintas. Gracias por usar Lumen.
              </p>
            </div>
          </div>
        </section>

        <section aria-labelledby="settings-studio" className="studio-card studio-ui" data-studio="lumen">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <p className="studio-kicker">Diseño</p>
              <h3 id="settings-studio" className="studio-heading mt-0.5 text-md font-semibold">{studio.name}</h3>
            </div>
            <span className="studio-pill">Versión {studio.version} · data-studio=&quot;lumen&quot;</span>
          </div>
          <p className="mt-2 text-xs leading-relaxed text-fg-muted">{studio.description}</p>
          <div className="mt-3 grid grid-cols-3 gap-2 sm:grid-cols-5" aria-label="Paleta de Lumen Studio">
            {studio.palette.map((color) => (
              <div key={color.token} className="min-w-0">
                <div className="studio-swatch" style={{ background: `rgb(var(${color.token}))` }} />
                <p className="mt-1 truncate text-[11px] font-medium" title={color.value}>{color.name}</p>
                <code className="block truncate text-[10px] text-fg-faint">{color.token}</code>
              </div>
            ))}
          </div>
          <p className="mt-3 text-[11px] leading-relaxed text-fg-faint">
            Tokens <code className="font-mono">--studio-*</code>, radios {studio.radii.join(' · ')} y componentes compartidos entre escritorio y móvil.
            El tema claro/oscuro cambia las superficies; la identidad se mantiene.
          </p>
        </section>

        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-line pt-3 text-xs text-fg-muted">
          <span>Lumen PDF {state.currentVersion || '1.0.0'} · Software libre para leer y editar tus PDF.</span>
          <button type="button" className="studio-link" onClick={() => void openExternal(AUTHOR_URL)}>
            Por eddydktslorp <Icon name="external" size={12} />
          </button>
        </div>
      </div>
    </Modal>
  );
}
