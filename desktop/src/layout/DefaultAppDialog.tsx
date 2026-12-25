import { useState } from 'react';
import { Logo } from '@/design/Logo';
import { useUi } from '@/store/uiStore';
import { Button } from '@/ui/Button';
import { Modal } from '@/ui/Modal';

/** Primera ejecución (y menú Ayuda): ofrece usar Lumen como visor de PDF predeterminado. */
export function DefaultAppDialog() {
  const [busy, setBusy] = useState(false);
  const close = () => {
    void window.lumen?.defaultApp.dismiss();
    useUi.getState().setDialog(null);
  };

  const accept = async () => {
    setBusy(true);
    const r = await window.lumen!.defaultApp.register();
    setBusy(false);
    useUi.getState().setDialog(null);
    if (r.ok) {
      useUi.getState().toast('Elige «Lumen PDF» en la ventana de Configuración que se abrió', 'success');
    } else {
      useUi.getState().toast(r.error ?? 'No se pudo registrar la aplicación', 'error');
    }
  };

  return (
    <Modal
      title="¿Usar Lumen PDF como visor predeterminado?"
      onClose={close}
      footer={
        <>
          <Button variant="ghost" onClick={close} disabled={busy}>Ahora no</Button>
          <Button variant="primary" icon="check" onClick={() => void accept()} disabled={busy}>Sí, establecer</Button>
        </>
      }
    >
      <div className="flex gap-3">
        <Logo size={48} className="shrink-0 rounded-full" />
        <div className="space-y-2 text-sm text-fg-muted">
          <p>Los archivos PDF se abrirán con Lumen al hacer doble clic, y aparecerá como opción en «Abrir con».</p>
          <p>Windows te pedirá confirmar la elección en Configuración: es un paso propio del sistema y solo se hace una vez.</p>
          <p>Si está disponible, también se activan las miniaturas de los PDF en el Explorador de archivos.</p>
        </div>
      </div>
    </Modal>
  );
}
