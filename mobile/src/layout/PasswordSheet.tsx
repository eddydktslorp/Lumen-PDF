import { useEffect, useState } from 'react';
import { openBytes } from '@/core/session';
import { useDoc } from '@/store/documentStore';
import { Button } from '@/ui/Button';
import { Sheet } from '@/ui/Sheet';

export function PasswordSheet() {
  const req = useDoc((s) => s.passwordRequest);
  const [pw, setPw] = useState('');
  useEffect(() => {
    if (!req) setPw('');
  }, [req]);
  if (!req) return null;
  const cancel = () => useDoc.getState().cancelPassword();
  const submit = () => void openBytes(req.bytes, req.name, req.path, pw);
  return (
    <Sheet title="Documento protegido" onClose={cancel}>
      <div className="space-y-3 py-2">
        <p className="text-sm text-fg-muted">{req.name} requiere contraseña.</p>
        <input autoFocus type="password" className="input" value={pw} onChange={(e) => setPw(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && submit()} placeholder="Contraseña" />
        {req.wrong && <p className="text-xs text-danger">Contraseña incorrecta.</p>}
        <Button variant="primary" onClick={submit}>Abrir</Button>
      </div>
    </Sheet>
  );
}
