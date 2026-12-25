import { useState } from 'react';
import { splitDocument } from '@/core/session';
import { useDoc } from '@/store/documentStore';
import { useUi } from '@/store/uiStore';
import { Button } from '@/ui/Button';
import { Field } from '@/ui/Controls';
import { Modal } from '@/ui/Modal';

export function SplitDialog() {
  const close = () => useUi.getState().setDialog(null);
  const total = useDoc((s) => s.numPages);
  const [text, setText] = useState(`1-${Math.ceil(total / 2)}, ${Math.ceil(total / 2) + 1}-${total}`);
  const [busy, setBusy] = useState(false);

  const go = async () => {
    setBusy(true);
    const ok = await splitDocument(text);
    setBusy(false);
    if (ok) close();
  };

  return (
    <Modal title="Dividir documento" onClose={close} footer={<><Button variant="ghost" onClick={close}>Cancelar</Button><Button variant="primary" disabled={busy} onClick={() => void go()}>Dividir</Button></>}>
      <p className="mb-3 text-sm text-fg-muted">Cada rango se guarda como un archivo PDF independiente. El documento tiene {total} páginas.</p>
      <Field label="Rangos (separados por comas)">
        <input autoFocus className="input" value={text} onChange={(e) => setText(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && void go()} placeholder="1-3, 5, 8-" />
      </Field>
    </Modal>
  );
}
