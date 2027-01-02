/* Puente con el proceso principal de Electron (electron/preload.cjs).
   En el navegador no existe y se usan alternativas web. */

export interface PickedFile {
  name: string;
  path: string | null;
  data: Uint8Array;
}

export interface DefaultAppStatus {
  /** true solo en Windows (donde se puede registrar como visor de PDF) */
  supported: boolean;
  isDefault: boolean;
  /** ya se mostró la pregunta de la primera vez */
  asked: boolean;
  /** hay un proveedor de miniaturas nativo (LumenThumb.dll) disponible para registrar */
  thumbnails: boolean;
}

export interface PrinterInfo {
  name: string;
  displayName: string;
  isDefault: boolean;
}

export interface PrintJobRequest {
  /** Una imagen por hoja (JPEG o PNG), ya distribuida y a la calidad elegida */
  images: Uint8Array[];
  ext: 'jpg' | 'png';
  widthMm: number;
  heightMm: number;
  copies: number;
  collate: boolean;
  color: boolean;
  duplex: 'simplex' | 'long' | 'short';
  printer: string; // '' = predeterminada
  /** true = enviar directo; false = abrir además el diálogo de impresión del sistema */
  silent: boolean;
}

export type UpdaterStatus =
  | 'idle'
  | 'checking'
  | 'up-to-date'
  | 'available'
  | 'downloading'
  | 'downloaded'
  | 'installing'
  | 'error';

export interface UpdaterState {
  status: UpdaterStatus;
  currentVersion: string;
  latestVersion: string | null;
  notes: string;
  releaseUrl: string;
  assetName: string;
  size: number;
  progress: number | null;
  downloadedPath: string | null;
  checkedAt: string | null;
  error: string | null;
}

export interface AutoStartState {
  supported: boolean;
  enabled: boolean;
  hidden: boolean;
}

export interface LumenBridge {
  platform: string;
  autoStart: {
    get(): Promise<AutoStartState>;
    set(value: { enabled: boolean; hidden: boolean }): Promise<AutoStartState>;
  };
  printers(): Promise<PrinterInfo[]>;
  printJob(job: PrintJobRequest): Promise<{ ok: boolean; cancelled?: boolean; error?: string }>;
  defaultApp: {
    status(): Promise<DefaultAppStatus>;
    /** Registra la app como visor de PDF y abre Configuración de Windows para confirmarlo */
    register(): Promise<{ ok: boolean; thumbnails: boolean; error?: string }>;
    /** Recuerda que ya se preguntó (no volver a mostrar el diálogo automáticamente) */
    dismiss(): Promise<void>;
  };
  openPdf(): Promise<(PickedFile & { path: string }) | null>;
  readPath(path: string): Promise<PickedFile & { path: string }>;
  saveFile(name: string, data: Uint8Array): Promise<string | null>;
  writePath(path: string, data: Uint8Array): Promise<void>;
  /** Guarda un archivo (p. ej. el QR de apoyo) en la carpeta Descargas y devuelve su ruta. */
  saveDownload(name: string, data: Uint8Array): Promise<string>;
  openExternal(url: string): Promise<boolean>;
  onOpenPath(cb: (path: string) => void): () => void;
  onSaveAndClose(cb: () => void): () => void;
  closeAfterSave(): void;
  updater: {
    status(): Promise<UpdaterState>;
    check(): Promise<UpdaterState>;
    download(): Promise<UpdaterState>;
    install(): Promise<{ ok: boolean; error?: string }>;
    onStatus(cb: (state: UpdaterState) => void): () => void;
  };
}

declare global {
  interface Window {
    lumen?: LumenBridge;
  }
}

const baseName = (p: string) => p.split(/[\\/]/).pop() ?? p;
export { baseName };

function pickFiles(multiple: boolean): Promise<PickedFile[]> {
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
  if (window.lumen) return window.lumen.openPdf();
  const [f] = await pickFiles(false);
  return f ?? null;
}

export const pickPdfFiles = (multiple = true) => pickFiles(multiple);

export async function readFileObject(file: File): Promise<PickedFile> {
  return { name: file.name, path: null, data: new Uint8Array(await file.arrayBuffer()) };
}

/** Devuelve la ruta/nombre guardado, o null si se cancela */
export async function writeFile(name: string, bytes: Uint8Array): Promise<string | null> {
  if (window.lumen) return window.lumen.saveFile(name, bytes);
  const w = window as unknown as { showSaveFilePicker?: (o: unknown) => Promise<{ name: string; createWritable: () => Promise<{ write: (b: Uint8Array) => Promise<void>; close: () => Promise<void> }> }> };
  if (w.showSaveFilePicker) {
    try {
      const handle = await w.showSaveFilePicker({ suggestedName: name, types: [{ description: 'PDF', accept: { 'application/pdf': ['.pdf'] } }] });
      const stream = await handle.createWritable();
      await stream.write(bytes);
      await stream.close();
      return handle.name;
    } catch (e) {
      if ((e as Error).name === 'AbortError') return null;
      throw e;
    }
  }
  const url = URL.createObjectURL(new Blob([bytes as BlobPart], { type: 'application/pdf' }));
  const a = document.createElement('a');
  a.href = url;
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
  return name;
}
