import { useDoc } from '@/store/documentStore';
import { useAnn } from '@/store/annotationStore';
import { useViewer } from '@/store/viewerStore';
import { useUi } from '@/store/uiStore';
import { applyAnnotations } from './export';
import * as ops from './pageOps';
import { fillFields } from './forms';
import { baseName, pickPdf, pickPdfFiles, writeFile, type PickedFile } from './fileio';

/* Orquestación: une stores + PDF + archivos. La UI y los comandos solo llaman aquí. */

const toast = (m: string, k: 'info' | 'success' | 'error' = 'info') => useUi.getState().toast(m, k);
const ENCRYPTED = 'Los documentos protegidos con contraseña se pueden ver, pero no editar.';

export const isDirty = () => useDoc.getState().dirty || useAnn.getState().items.length > 0;

/* ---------------------------- Abrir / cerrar ---------------------------- */

export async function openBytes(bytes: Uint8Array, name: string, path?: string | null, password?: string) {
  await useDoc.getState().open(bytes, name, path ?? null, password);
  const d = useDoc.getState();
  if (d.error) {
    toast(d.error, 'error');
    return;
  }
  if (!d.pdf) return; // pidió contraseña
  useAnn.getState().reset();
  useViewer.getState().reset();
  document.title = `${name} — Lumen PDF`;
  if (path) useUi.getState().addRecent({ name, path });
}

export async function openPicked(f: PickedFile | null) {
  if (!f) return;
  if (isDirty() && !window.confirm('Hay cambios sin guardar. ¿Abrir otro documento de todos modos?')) return;
  await openBytes(f.data, f.name, f.path);
}

export const openFromPicker = async () => openPicked(await pickPdf());

export async function openPath(path: string) {
  if (!window.lumen) return;
  try {
    await openPicked(await window.lumen.readPath(path));
  } catch (e) {
    const message = ((e as Error).message || 'No se pudo abrir el documento').replace(/^Error invoking remote method '[^']+': Error: /, '');
    toast(message, 'error');
  }
}

export function closeDocument() {
  if (isDirty() && !window.confirm('Hay cambios sin guardar. ¿Cerrar de todos modos?')) return;
  useDoc.getState().close();
  useAnn.getState().reset();
  useViewer.getState().reset();
  document.title = 'Lumen PDF';
}

/* ---------------------------- Anotaciones → bytes ---------------------------- */

/** Estampa las anotaciones en el PDF y las quita de la capa editable. */
export async function bakeAnnotations(): Promise<boolean> {
  const { items } = useAnn.getState();
  const d = useDoc.getState();
  if (!items.length || !d.bytes || !d.pdf) return false;
  if (d.password) throw new Error(ENCRYPTED);
  const out = await applyAnnotations(d.bytes, items, d.pdf);
  await d.replaceBytes(out);
  useAnn.getState().reset();
  return true;
}

/** Bytes del documento con las anotaciones pendientes estampadas, SIN modificar el documento abierto */
export async function bytesWithAnnotations(): Promise<Uint8Array | null> {
  const d = useDoc.getState();
  if (!d.bytes || !d.pdf) return null;
  const { items } = useAnn.getState();
  if (!items.length) return d.bytes;
  if (d.password) throw new Error(ENCRYPTED);
  return applyAnnotations(d.bytes, items, d.pdf);
}

/* ---------------------------- Guardar / imprimir ---------------------------- */

export async function saveDocument(saveAs = false): Promise<boolean> {
  try {
    const d0 = useDoc.getState();
    if (!d0.bytes) return false;
    await bakeAnnotations();
    const d = useDoc.getState();
    const bytes = d.bytes!;
    const name = d.fileName ?? 'documento.pdf';
    if (!saveAs && d.filePath && window.lumen) {
      await window.lumen.writePath(d.filePath, bytes);
      d.markSaved(d.filePath, name);
      toast('Documento guardado', 'success');
      return true;
    }
    const saved = await writeFile(name, bytes);
    if (saved === null) return false;
    d.markSaved(window.lumen ? saved : null, baseName(saved));
    document.title = `${baseName(saved)} — Lumen PDF`;
    toast('Documento guardado', 'success');
    return true;
  } catch (e) {
    toast((e as Error).message || 'No se pudo guardar', 'error');
    return false;
  }
}

/** Abre el visor de impresión (vista previa + opciones). La impresión real ocurre allí. */
export function printDocument() {
  if (useDoc.getState().pdf) useUi.getState().setDialog('print');
}

/* ---------------------------- Operaciones de página ---------------------------- */

/** Aplica una operación sobre los bytes, estampando antes las anotaciones pendientes. */
async function pageOp(fn: (bytes: Uint8Array) => Promise<Uint8Array>, success?: string) {
  try {
    const d = useDoc.getState();
    if (!d.bytes) return false;
    if (d.password) throw new Error(ENCRYPTED);
    await bakeAnnotations();
    const out = await fn(useDoc.getState().bytes!);
    await useDoc.getState().replaceBytes(out);
    if (success) toast(success, 'success');
    return true;
  } catch (e) {
    toast((e as Error).message || 'La operación falló', 'error');
    return false;
  }
}

/** Páginas objetivo: las seleccionadas en miniaturas o, si no hay, la actual (índices base 0) */
export function targetPages(): number[] {
  const v = useViewer.getState();
  return v.selectedPages.length ? [...v.selectedPages].sort((a, b) => a - b) : [v.page - 1];
}

export const rotatePages = (delta: 90 | -90 | 180) => {
  const idx = targetPages();
  return pageOp((b) => ops.rotatePages(b, idx, delta));
};

export async function deleteSelectedPages() {
  const idx = targetPages();
  if (idx.length >= useDoc.getState().numPages) return toast('No puedes eliminar todas las páginas.', 'error');
  if (await pageOp((b) => ops.deletePages(b, idx), idx.length === 1 ? 'Página eliminada' : `${idx.length} páginas eliminadas`)) {
    const v = useViewer.getState();
    v.setSelectedPages([]);
    v.goTo(Math.min(v.page, useDoc.getState().numPages));
  }
}

export async function insertBlankPage() {
  const after = Math.max(...targetPages());
  if (await pageOp((b) => ops.insertBlankPage(b, after), 'Página en blanco añadida')) useViewer.getState().goTo(after + 2);
}

export async function movePage(from: number, to: number) {
  if (await pageOp((b) => ops.movePage(b, from, to))) {
    useViewer.getState().setSelectedPages([to]);
    useViewer.getState().goTo(to + 1);
  }
}

export async function extractSelectedPages() {
  try {
    await bakeAnnotations();
    const d = useDoc.getState();
    if (!d.bytes) return;
    const idx = targetPages();
    const out = await ops.extractPages(d.bytes, idx);
    const base = (d.fileName ?? 'documento').replace(/\.pdf$/i, '');
    if ((await writeFile(`${base}_extracto.pdf`, out)) !== null) toast(`${idx.length} página(s) extraídas`, 'success');
  } catch (e) {
    toast((e as Error).message || 'No se pudo extraer', 'error');
  }
}

export async function mergeFiles() {
  const files = await pickPdfFiles(true);
  if (!files.length) return;
  await pageOp(async (b) => {
    let cur = b;
    for (const f of files) cur = await ops.appendPdf(cur, f.data);
    return cur;
  }, `${files.length} documento(s) añadidos al final`);
}

export async function splitDocument(rangesText: string) {
  try {
    await bakeAnnotations();
    const d = useDoc.getState();
    if (!d.bytes) return false;
    const ranges = ops.parseRanges(rangesText, d.numPages);
    const base = (d.fileName ?? 'documento').replace(/\.pdf$/i, '');
    let saved = 0;
    for (let i = 0; i < ranges.length; i++) {
      const out = await ops.extractPages(d.bytes, ranges[i]);
      if ((await writeFile(`${base}_parte${i + 1}.pdf`, out)) !== null) saved++;
    }
    if (saved) toast(`${saved} archivo(s) creados`, 'success');
    return true;
  } catch (e) {
    toast((e as Error).message, 'error');
    return false;
  }
}

export const saveMetadata = (m: ops.Metadata) => pageOp((b) => ops.setMetadata(b, m), 'Propiedades actualizadas');
export const applyFormValues = (values: Record<string, string | boolean>) => pageOp((b) => fillFields(b, values), 'Formulario actualizado');
