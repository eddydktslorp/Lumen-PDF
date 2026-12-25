import { useEffect, useState } from 'react';
import { openBytes } from '@/core/session';
import { useDoc } from '@/store/documentStore';
import { Button } from '@/ui/Button';
import { Modal } from '@/ui/Modal';

export function PasswordDialog() {
  const req = useDoc((s) => s.passwordRequest);
  const [pw, setPw] = useState('');
  useEffect(() => {
    if (!req) setPw('');
  }, [req]);
  if (!req) return null;
  const submit = () => void openBytes(req.bytes, req.name, req.path, pw);
  return (
    <Modal title="Documento protegido" onClose={() => useDoc.getState().cancelPassword()} footer={<><Button variant="ghost" onClick={() => useDoc.getState().cancelPassword()}>Cancelar</Button><Button variant="primary" onClick={submit}>Abrir</Button></>}>
      <p className="mb-3 text-sm text-fg-muted">{req.name} requiere contraseña.</p>
      <input autoFocus type="password" className="input" value={pw} onChange={(e) => setPw(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && submit()} placeholder="Contraseña" />
      {req.wrong && <p className="mt-2 text-xs text-danger">Contraseña incorrecta.</p>}
    </Modal>
  );
}
