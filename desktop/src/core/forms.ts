import { PDFCheckBox, PDFDocument, PDFDropdown, PDFOptionList, PDFRadioGroup, PDFTextField, StandardFonts } from 'pdf-lib';

export type FormKind = 'text' | 'checkbox' | 'radio' | 'dropdown' | 'list' | 'other';
export interface FormField {
  name: string;
  kind: FormKind;
  value: string | boolean;
  options?: string[];
  readOnly: boolean;
}

export async function listFields(bytes: Uint8Array): Promise<FormField[]> {
  const doc = await PDFDocument.load(bytes);
  const out: FormField[] = [];
  for (const f of doc.getForm().getFields()) {
    const name = f.getName();
    const readOnly = f.isReadOnly();
    if (f instanceof PDFTextField) out.push({ name, kind: 'text', value: f.getText() ?? '', readOnly });
    else if (f instanceof PDFCheckBox) out.push({ name, kind: 'checkbox', value: f.isChecked(), readOnly });
    else if (f instanceof PDFRadioGroup) out.push({ name, kind: 'radio', value: f.getSelected() ?? '', options: f.getOptions(), readOnly });
    else if (f instanceof PDFDropdown) out.push({ name, kind: 'dropdown', value: f.getSelected()[0] ?? '', options: f.getOptions(), readOnly });
    else if (f instanceof PDFOptionList) out.push({ name, kind: 'list', value: f.getSelected()[0] ?? '', options: f.getOptions(), readOnly });
    else out.push({ name, kind: 'other', value: '', readOnly: true });
  }
  return out;
}

/** Aplica solo los valores que cambiaron (name → valor). */
export async function fillFields(bytes: Uint8Array, values: Record<string, string | boolean>): Promise<Uint8Array> {
  const doc = await PDFDocument.load(bytes);
  const form = doc.getForm();
  for (const [name, value] of Object.entries(values)) {
    try {
      const f = form.getField(name);
      if (f instanceof PDFTextField) f.setText(String(value));
      else if (f instanceof PDFCheckBox) value ? f.check() : f.uncheck();
      else if (f instanceof PDFRadioGroup) (value ? f.select(String(value)) : f.clear());
      else if (f instanceof PDFDropdown) (value ? f.select(String(value)) : f.clear());
      else if (f instanceof PDFOptionList) (value ? f.select(String(value)) : f.clear());
    } catch {
      /* campo no editable: se ignora */
    }
  }
  form.updateFieldAppearances(await doc.embedFont(StandardFonts.Helvetica));
  return doc.save();
}
