import { useState } from 'react';
import { Directory, Filesystem } from '@capacitor/filesystem';
import { Share } from '@capacitor/share';
import qrImage from '@/assets/apoyo-qr.png';
import { Icon } from '@/design/icons';
import { useStudio } from '@/design/StudioProvider';
import { markInternalTrip } from '@/core/external';
import { bytesToBase64, isNative, LumenNative } from '@/core/native';
import { CURRENT_VERSION, checkMobileUpdate, openExternalUrl, type UpdateCheckResult } from '@/core/updater';
import { useAnn } from '@/store/annotationStore';
import { useDoc } from '@/store/documentStore';
import { useUi } from '@/store/uiStore';
import { Button } from '@/ui/Button';

const KOFI_URL = 'https://ko-fi.com/eddydktslorp';
const AUTHOR_URL = 'https://github.com/eddydktslorp';
const QR_NAME = 'apoyo-lumen-qr.png';

function formatBytes(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return '';
  if (bytes >= 1024 * 1024) return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
  return `${Math.max(1, Math.round(bytes / 1024))} KB`;
}

function messageOf(error: unknown, fallback: string): string {
  return error instanceof Error && error.message ? error.message : fallback;
}

export function SettingsBody() {
  const theme = useUi((s) => s.theme);
  const setTheme = useUi((s) => s.setTheme);
  const toast = useUi((s) => s.toast);
  const studio = useStudio();
  const dirty = useDoc((s) => s.dirty) || useAnn((s) => s.items.length > 0);
  const [check, setCheck] = useState<UpdateCheckResult | null>(null);
  const [checking, setChecking] = useState(false);
  const [opening, setOpening] = useState(false);
  const [qrPath, setQrPath] = useState<string | null>(null);
  const [qrError, setQrError] = useState<string | null>(null);
  const [qrBusy, setQrBusy] = useState(false);

  const open = async (url: string) => {
    try {
      await openExternalUrl(url);
    } catch (error) {
      toast(messageOf(error, 'No se pudo abrir el enlace.'), 'error');
    }
  };

  const runCheck = async () => {
    if (checking) return;
    setChecking(true);
    try {
      const result = await checkMobileUpdate();
      setCheck(result);
      if (result.status === 'error') toast(result.error, 'error');
    } catch (error) {
      const message = messageOf(error, 'No se pudo comprobar la actualización.');
      setCheck({ status: 'error', currentVersion: CURRENT_VERSION, error: message });
      toast(message, 'error');
    } finally {
      setChecking(false);
    }
  };

  const update = check?.status === 'available' ? check.update : null;
  const openUpdate = async () => {
    if (!update || opening) return;
    setOpening(true);
    try {
      await openExternalUrl(update.url);
    } catch (error) {
      toast(messageOf(error, 'No se pudo abrir la descarga.'), 'error');
    } finally {
      setOpening(false);
    }
  };

  const saveQr = async () => {
    if (qrBusy) return;
    setQrBusy(true);
    setQrError(null);
    try {
      const response = await fetch(qrImage);
      if (!response.ok) throw new Error('No se pudo preparar el QR.');
      const bytes = new Uint8Array(await response.arrayBuffer());
      if (isNative()) {
        markInternalTrip();
        let savedPath: string | null = null;
        try {
          const saved = await LumenNative.saveImage({ base64: bytesToBase64(bytes), name: QR_NAME });
          savedPath = saved.path;
        } catch {
          /* Android 9 o anterior: se ofrece la hoja Compartir para guardarlo a mano. */
        }
        if (savedPath) {
          setQrPath(savedPath);
        } else {
          const written = await Filesystem.writeFile({
            path: `compartir/${QR_NAME}`,
            data: bytesToBase64(bytes),
            directory: Directory.Cache,
            recursive: true,
          });
          await Share.share({
            title: QR_NAME,
            dialogTitle: 'Guardar o compartir el QR de apoyo',
            files: [written.uri],
          });
          setQrPath('la hoja de compartir de Android');
        }
      } else {
        const url = URL.createObjectURL(new Blob([bytes as BlobPart], { type: 'image/png' }));
        const anchor = document.createElement('a');
        anchor.href = url;
        anchor.download = QR_NAME;
        anchor.click();
        setTimeout(() => URL.revokeObjectURL(url), 10_000);
        setQrPath('la carpeta de descargas del navegador');
      }
    } catch (error) {
      const message = messageOf(error, 'No se pudo guardar el QR.');
      if (!/cancel/i.test(message)) {
        setQrError(message);
        toast(message, 'error');
      }
    } finally {
      setQrBusy(false);
    }
  };

  let updateMessage = 'Comprueba si hay una versión nueva. La descarga y la instalación siempre requieren tu acción.';
  if (checking) updateMessage = 'Buscando una versión nueva en GitHub…';
  else if (check?.status === 'up-to-date') updateMessage = `Estás al día: tienes la versión ${check.currentVersion}.`;
  else if (check?.status === 'available') updateMessage = `Hay una versión nueva: Lumen PDF ${check.update.version}.`;
  else if (check?.status === 'error') updateMessage = check.error;

  return (
    <div className="studio-ui space-y-5 py-1">
      <section aria-labelledby="m-settings-appearance">
        <h3 id="m-settings-appearance" className="studio-heading mb-2 text-md font-semibold">Apariencia</h3>
        <div className="studio-card">
          <p className="text-sm font-medium">Tema de la interfaz</p>
          <p className="mt-0.5 text-xs leading-relaxed text-fg-muted">Elige cómo se ven los paneles de Lumen en tu teléfono.</p>
          <div role="group" aria-label="Tema de la interfaz" className="mt-3 grid grid-cols-2 gap-2">
            <Button variant={theme === 'light' ? 'primary' : 'secondary'} icon="sun" aria-pressed={theme === 'light'} onClick={() => setTheme('light')}>
              Claro
            </Button>
            <Button variant={theme === 'dark' ? 'primary' : 'secondary'} icon="moon" aria-pressed={theme === 'dark'} onClick={() => setTheme('dark')}>
              Oscuro
            </Button>
          </div>
        </div>
      </section>

      <section aria-labelledby="m-settings-updates">
        <h3 id="m-settings-updates" className="studio-heading mb-2 text-md font-semibold">Actualizaciones</h3>
        <div className="studio-card">
          <p className="text-sm font-medium">Lumen PDF {CURRENT_VERSION}</p>
          <p className="mt-0.5 text-xs text-fg-muted">Versión instalada · Android</p>
          <p
            role={check?.status === 'error' ? 'alert' : 'status'}
            aria-live="polite"
            className={`mt-3 text-xs leading-relaxed ${check?.status === 'error' ? 'text-danger' : check?.status === 'available' || check?.status === 'up-to-date' ? 'text-success' : 'text-fg-muted'}`}
          >
            {updateMessage}
          </p>

          {update && (
            <div className="mt-3 border-t border-line pt-3">
              <p className="studio-kicker mb-1">Novedades de Lumen PDF {update.version}</p>
              {update.notes && <p className="whitespace-pre-line text-xs leading-relaxed text-fg-muted">{update.notes}</p>}
              <Button className="mt-3 w-full" variant="primary" icon="download" disabled={opening} onClick={() => void openUpdate()}>
                {opening ? 'Abriendo descarga…' : `Descargar APK${formatBytes(update.size) ? ` (${formatBytes(update.size)})` : ''}`}
              </Button>
              <p className="mt-2 text-[11px] leading-relaxed text-fg-faint">
                Abre la descarga en el navegador. Android te pedirá confirmar la instalación de la nueva versión; tus documentos y preferencias se conservan.
                {dirty && ' Tienes cambios sin guardar: guárdalos antes de actualizar.'}
              </p>
              <button type="button" className="studio-link mt-2" onClick={() => void open(update.releaseUrl)}>
                Ver la release en GitHub <Icon name="external" size={12} />
              </button>
            </div>
          )}

          <Button className="mt-3 w-full" variant="secondary" icon="refresh" disabled={checking} onClick={() => void runCheck()}>
            {checking ? 'Buscando…' : 'Buscar actualizaciones'}
          </Button>
          <p className="mt-2 text-[11px] leading-relaxed text-fg-faint">
            La app consulta el manifiesto público de Lumen en GitHub al iniciar y cuando lo pides. No se descarga nada hasta que tocas Descargar APK y Android siempre pide tu confirmación antes de instalar.
          </p>
        </div>
      </section>

      <section aria-labelledby="m-settings-privacy">
        <h3 id="m-settings-privacy" className="studio-heading mb-2 text-md font-semibold">Privacidad y datos</h3>
        <div className="studio-card text-xs leading-relaxed text-fg-muted">
          <p>
            Lumen PDF no tiene cuentas, anuncios ni telemetría. Tus documentos se procesan en este dispositivo y no se suben a un servidor. La única conexión de red es la comprobación de actualizaciones (al iniciar o cuando la pides); el contenido del PDF no se envía.
          </p>
          <p className="mt-2">
            Las preferencias y los documentos recientes se guardan solo en tu teléfono. Puedes borrar los datos de Lumen desde Android → Ajustes → Aplicaciones → Lumen PDF → Almacenamiento.
          </p>
        </div>
      </section>

      <section aria-labelledby="m-settings-support">
        <h3 id="m-settings-support" className="studio-heading mb-2 text-md font-semibold">Apoyar el proyecto</h3>
        <div className="studio-card">
          <img
            src={qrImage}
            alt="Código QR de Yape para apoyar el desarrollo de Lumen PDF"
            className="mx-auto h-44 w-44 rounded-lg border border-line bg-white p-2"
          />
          <p className="mt-3 text-sm leading-relaxed text-fg">
            Lumen PDF es gratuito y de código abierto. Si te resulta útil, puedes apoyar su desarrollo con Ko-fi; desde Perú también puedes escanear o guardar este QR de Yape.
          </p>
          <div className="mt-3 grid grid-cols-1 gap-2">
            <Button variant="primary" icon="heart" onClick={() => void open(KOFI_URL)}>
              Apoyar en Ko-fi
            </Button>
            <Button variant="secondary" icon="download" disabled={qrBusy} onClick={() => void saveQr()}>
              {qrBusy ? 'Preparando QR…' : 'Descargar QR'}
            </Button>
          </div>
          {qrPath && <p role="status" className="mt-2 break-all text-xs text-success">QR disponible en {qrPath}.</p>}
          {qrError && <p role="alert" className="mt-2 text-xs text-danger">{qrError}</p>}
          <p className="mt-3 text-[11px] leading-relaxed text-fg-faint">Apoyar es completamente opcional y no desbloquea funciones distintas. Gracias por usar Lumen.</p>
        </div>
      </section>

      <section aria-labelledby="m-settings-studio" className="studio-card studio-ui" data-studio="lumen">
        <p className="studio-kicker">Diseño</p>
        <div className="mt-0.5 flex flex-wrap items-center justify-between gap-2">
          <h3 id="m-settings-studio" className="studio-heading text-md font-semibold">{studio.name}</h3>
          <span className="studio-pill">Versión {studio.version} · data-studio=&quot;lumen&quot;</span>
        </div>
        <p className="mt-2 text-xs leading-relaxed text-fg-muted">{studio.description}</p>
        <div className="mt-3 grid grid-cols-3 gap-2" aria-label="Paleta de Lumen Studio">
          {studio.palette.map((color) => (
            <div key={color.token} className="min-w-0">
              <div className="studio-swatch" style={{ background: `rgb(var(${color.token}))` }} />
              <p className="mt-1 truncate text-[11px] font-medium" title={color.value}>{color.name}</p>
              <code className="block truncate text-[10px] text-fg-faint">{color.token}</code>
            </div>
          ))}
        </div>
        <p className="mt-3 text-[11px] leading-relaxed text-fg-faint">
          Tokens <code className="font-mono">--studio-*</code>, radios {studio.radii.join(' · ')} y componentes compartidos entre escritorio y móvil. El tema claro/oscuro cambia las superficies; la identidad se mantiene.
        </p>
      </section>

      <div className="flex flex-wrap items-center justify-between gap-2 border-t border-line pt-3 text-xs text-fg-muted">
        <span>Lumen PDF {CURRENT_VERSION} · Software libre para leer y editar tus PDF.</span>
        <button type="button" className="studio-link min-h-[44px] px-1" onClick={() => void open(AUTHOR_URL)}>
          Por eddydktslorp <Icon name="external" size={12} />
        </button>
      </div>
    </div>
  );
}
