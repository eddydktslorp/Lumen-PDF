import { useEffect, useState } from 'react';
import { listFields, type FormField } from '@/core/forms';
import { applyFormValues } from '@/core/session';
import { useDoc } from '@/store/documentStore';
import { Button } from '@/ui/Button';
import { EmptyHint, Spinner } from '@/ui/Controls';

export function FormsPanel() {
  const bytes = useDoc((s) => s.bytes);
  const version = useDoc((s) => s.version);
  const [fields, setFields] = useState<FormField[] | null>(null);
  const [edits, setEdits] = useState<Record<string, string | boolean>>({});

  useEffect(() => {
    if (!bytes) return;
    let cancelled = false;
    setFields(null);
    setEdits({});
    listFields(bytes).then((f) => !cancelled && setFields(f)).catch(() => !cancelled && setFields([]));
    return () => {
      cancelled = true;
    };
  }, [version]); // eslint-disable-line react-hooks/exhaustive-deps

  if (fields === null) return <div className="grid h-full place-items-center"><Spinner /></div>;
  if (!fields.length) return <EmptyHint icon="form" title="Sin campos de formulario">Este PDF no contiene campos rellenables.</EmptyHint>;

  const val = (f: FormField) => edits[f.name] ?? f.value;
  const set = (name: string, v: string | boolean) => setEdits((e) => ({ ...e, [name]: v }));
  const dirty = Object.keys(edits).length > 0;

  return (
    <div className="flex h-full flex-col">
      <div className="min-h-0 flex-1 space-y-3 overflow-y-auto p-3">
        {fields.map((f) => (
          <label key={f.name} className="block">
            <span className="mb-1 block truncate text-xs text-fg-muted" title={f.name}>{f.name}</span>
            {f.kind === 'checkbox' ? (
              <input type="checkbox" disabled={f.readOnly} checked={!!val(f)} onChange={(e) => set(f.name, e.target.checked)} className="h-4 w-4 accent-accent" />
            ) : f.kind === 'text' ? (
              <input className="input" disabled={f.readOnly} value={String(val(f))} onChange={(e) => set(f.name, e.target.value)} />
            ) : f.options ? (
              <select className="input" disabled={f.readOnly} value={String(val(f))} onChange={(e) => set(f.name, e.target.value)}>
                <option value="">—</option>
                {f.options.map((o) => <option key={o} value={o}>{o}</option>)}
              </select>
            ) : (
              <span className="text-xs text-fg-faint">No editable</span>
            )}
          </label>
        ))}
      </div>
      <div className="shrink-0 border-t border-line p-3">
        <Button variant="primary" className="w-full" disabled={!dirty} onClick={() => void applyFormValues(edits)}>Aplicar cambios</Button>
      </div>
    </div>
  );
}
