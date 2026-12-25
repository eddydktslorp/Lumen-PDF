import { Capacitor } from '@capacitor/core';
import { Directory, Filesystem } from '@capacitor/filesystem';
import { Share } from '@capacitor/share';
import { bytesToBase64, isNative, LumenNative } from './native';
import { markInternalTrip } from './external';

/* Archivos en Android.
   · Abrir: selector de documentos del sistema (<input type=file>, que Capacitor enlaza con el selector de Android)
            y PDFs recibidos desde otras apps (content://…, ver core/launch.ts).
   · Guardar: se escribe una copia y se abre la hoja "Compartir" de Android, desde donde se elige
              Drive, Archivos, WhatsApp, correo… (evita pedir permisos de almacenamiento).
   · Imprimir: servicio de impresión de Android (plugin LumenNative). */

export interface PickedFile {
  name: string;
  path: string | null;
  data: Uint8Array;
}

export const baseName = (p: string) => decodeURIComponent(p.split(/[\\/]/).pop() ?? p).replace(/\?.*$/, '');

function pickFiles(multiple: boolean): Promise<PickedFile[]> {
  markInternalTrip();
  return new Promise((resolve) => {
    const input = document.createElement('input');
    input.type = 'file';
    input.accept = 'application/pdf,.pdf';
    input.multiple = multiple;
    input.onchange = async () => {
      const files = Array.from(input.files ?? []);
      resolve(await Promise.all(files.map(async (f) => ({ name: f.name, path: null, data: new Uint8Array(await f.arrayBuffer()) }))));
    };
    input.addEventListener('cancel', () => resolve([]));
    input.click();
  });
}

export async function pickPdf(): Promise<PickedFile | null> {
  const [f] = await pickFiles(false);
  return f ?? null;
}
export const pickPdfFiles = (multiple = true) => pickFiles(multiple);

export async function readFileObject(file: File): Promise<PickedFile> {
  return { name: file.name, path: null, data: new Uint8Array(await file.arrayBuffer()) };
}

/** Lee un archivo por URI (content:// o file://) recibido desde el sistema */
export async function readUri(uri: string, nameHint?: string): Promise<PickedFile> {
  let data: Uint8Array | null = null;
  try {
    const res = await fetch(Capacitor.convertFileSrc(uri));
    if (res.ok) data = new Uint8Array(await res.arrayBuffer());
  } catch {
    /* se prueba con el plugin de archivos */
  }
  if (!data) {
    const r = await Filesystem.readFile({ path: uri });
    const b64 = typeof r.data === 'string' ? r.data : '';
    const bin = atob(b64);
    data = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) data[i] = bin.charCodeAt(i);
  }
  return { name: nameHint || baseName(uri) || 'documento.pdf', path: uri, data };
}

/** Devuelve el nombre con el que se guardó/compartió, o null si se cancela */
export async function writeFile(name: string, bytes: Uint8Array): Promise<string | null> {
  const safe = name.replace(/[\\/:*?"<>|]+/g, '_') || 'documento.pdf';
  if (isNative()) {
    markInternalTrip();
    const written = await Filesystem.writeFile({ path: `export/${safe}`, data: bytesToBase64(bytes), directory: Directory.Cache, recursive: true });
    try {
      await Share.share({ title: safe, dialogTitle: 'Guardar o enviar PDF', files: [written.uri] });
    } catch (e) {
      const m = (e as Error).message ?? '';
      if (/cancel/i.test(m)) return null;
      throw e;
    }
    return safe;
  }
  // Navegador (desarrollo): descarga normal
  const url = URL.createObjectURL(new Blob([bytes as BlobPart], { type: 'application/pdf' }));
  const a = document.createElement('a');
  a.href = url;
  a.download = safe;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
  return safe;
}

export async function printBytes(bytes: Uint8Array, name = 'documento.pdf'): Promise<void> {
  if (isNative()) {
    markInternalTrip();
    await LumenNative.printPdf({ base64: bytesToBase64(bytes), name });
    return;
  }
  const url = URL.createObjectURL(new Blob([bytes as BlobPart], { type: 'application/pdf' }));
  const frame = document.createElement('iframe');
  frame.style.cssText = 'position:fixed;width:0;height:0;border:0;visibility:hidden';
  frame.src = url;
  frame.onload = () => {
    frame.contentWindow?.focus();
    frame.contentWindow?.print();
    setTimeout(() => {
      frame.remove();
      URL.revokeObjectURL(url);
    }, 60_000);
  };
  document.body.appendChild(frame);
}
