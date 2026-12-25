const { app, BrowserWindow, ipcMain, dialog, Menu, shell } = require('electron');
const fs = require('node:fs/promises');
const fsSync = require('node:fs');
const path = require('node:path');
const os = require('node:os');
const { execFile } = require('node:child_process');
const registerHandler = ipcMain.handle.bind(ipcMain);

const isDev = !!process.env.VITE_DEV;
const IS_WIN = process.platform === 'win32';
const PROGID = 'LumenPDF.Document';
const APP_NAME = 'Lumen PDF';
const THUMB_CLSID = '{7B1C6E3A-2D41-4B8E-9C55-5A3F0E8D1A42}'; // debe coincidir con native/thumbnail-provider/LumenThumb.cpp
const THUMB_HANDLER_IID = '{e357fccd-a995-4576-b01f-234630154e96}'; // IThumbnailProvider

let win = null;
let pendingPath = process.argv.find((a, i) => i > 0 && /\.pdf$/i.test(a)) ?? null;
let allowClose = false;
const readablePaths = new Map();
const writablePaths = new Set();
const pathKey = (p) => (IS_WIN ? path.resolve(p).toLowerCase() : path.resolve(p));

app.setAppUserModelId('com.lumenpdf.app');

/* ------------------------------------------------------------------ */
/*  Ajustes persistentes (userData/settings.json)                      */
/* ------------------------------------------------------------------ */
const settingsFile = () => path.join(app.getPath('userData'), 'settings.json');
function readSettings() {
  try {
    return JSON.parse(fsSync.readFileSync(settingsFile(), 'utf8'));
  } catch {
    return {};
  }
}
function writeSettings(patch) {
  const next = { ...readSettings(), ...patch };
  try {
    fsSync.mkdirSync(path.dirname(settingsFile()), { recursive: true });
    fsSync.writeFileSync(settingsFile(), JSON.stringify(next, null, 2));
  } catch {
    /* sin permisos de escritura: se ignora */
  }
  return next;
}

/* ------------------------------------------------------------------ */
/*  Rutas e IPC: solo se aceptan archivos elegidos en esta app         */
/* ------------------------------------------------------------------ */
function addReadablePath(p) {
  if (typeof p !== 'string' || !p) return null;
  const abs = path.resolve(p);
  readablePaths.set(pathKey(abs), abs);
  return abs;
}

/** Autoriza un PDF abierto/guardado y lo recuerda para poder reabrirlo desde «Recientes». */
function grantAccess(p) {
  const abs = addReadablePath(p);
  if (!abs) return null;
  writablePaths.add(pathKey(abs));
  if (/\.pdf$/i.test(abs)) {
    const previous = readSettings().recentPaths;
    const recent = Array.isArray(previous) ? previous.filter((x) => typeof x === 'string' && pathKey(x) !== pathKey(abs)) : [];
    writeSettings({ recentPaths: [abs, ...recent].slice(0, 8) });
  }
  return abs;
}

function isTrustedSender(event) {
  if (!win || event.sender !== win.webContents || !event.senderFrame) return false;
  const main = win.webContents.mainFrame;
  return event.senderFrame.processId === main.processId && event.senderFrame.routingId === main.routingId;
}

/** Todos los handlers IPC comprueban que vienen del frame principal de la ventana. */
function handle(channel, listener) {
  registerHandler(channel, (event, ...args) => {
    if (!isTrustedSender(event)) throw new Error('Origen IPC no autorizado');
    return listener(event, ...args);
  });
}

const EXTERNAL_PROTOCOLS = new Set(['http:', 'https:', 'mailto:']);

function openExternalUrl(raw) {
  try {
    const url = new URL(raw);
    if (EXTERNAL_PROTOCOLS.has(url.protocol)) void shell.openExternal(url.href).catch(() => undefined);
  } catch {
    /* URL no válida: se ignora */
  }
}

function isAppUrl(raw) {
  try {
    const url = new URL(raw);
    if (isDev) return url.origin === 'http://localhost:5173';
    return url.protocol === 'file:' && decodeURIComponent(url.pathname).toLowerCase().endsWith('/dist/index.html');
  } catch {
    return false;
  }
}

/* ------------------------------------------------------------------ */
/*  Integración con Windows (todo en HKCU: no requiere administrador)  */
/* ------------------------------------------------------------------ */

/** En la versión portable, process.execPath apunta a una carpeta temporal; el .exe real es PORTABLE_EXECUTABLE_FILE */
const exePath = () => process.env.PORTABLE_EXECUTABLE_FILE || process.execPath;

const run = (cmd, args) =>
  new Promise((resolve, reject) => execFile(cmd, args, { windowsHide: true }, (err, stdout) => (err ? reject(err) : resolve(stdout))));
const reg = (args) => run('reg', args);

async function regSet(key, valueName, data, type = 'REG_SZ') {
  const args = ['add', key, ...(valueName ? ['/v', valueName] : ['/ve']), '/t', type];
  if (type !== 'REG_NONE') args.push('/d', data);
  args.push('/f');
  await reg(args);
}

async function isDefaultPdfHandler() {
  if (!IS_WIN) return false;
  try {
    const out = await reg(['query', 'HKCU\\Software\\Microsoft\\Windows\\CurrentVersion\\Explorer\\FileExts\\.pdf\\UserChoice', '/v', 'ProgId']);
    return out.includes(PROGID);
  } catch {
    return false;
  }
}

/** Busca LumenThumb.dll (empaquetada en resources/thumbhandler o, en desarrollo, en native/bin) */
function bundledThumbDll() {
  const candidates = [
    path.join(process.resourcesPath || '', 'thumbhandler', 'LumenThumb.dll'),
    path.join(__dirname, '..', 'native', 'bin', 'LumenThumb.dll'),
  ];
  return candidates.find((p) => fsSync.existsSync(p)) ?? null;
}

async function registerThumbnails() {
  const src = bundledThumbDll();
  if (!src) return false;
  // En la versión portable los recursos viven en una carpeta temporal que se borra al cerrar:
  // la DLL se copia a una ubicación permanente antes de registrarla.
  const dir = path.join(app.getPath('userData'), 'thumbhandler');
  await fs.mkdir(dir, { recursive: true });
  const dst = path.join(dir, 'LumenThumb.dll');
  try {
    await fs.copyFile(src, dst);
  } catch {
    /* si está en uso (Explorador la tiene cargada) se mantiene la copia anterior */
  }
  const clsid = `HKCU\\Software\\Classes\\CLSID\\${THUMB_CLSID}`;
  await regSet(clsid, null, 'Lumen PDF Thumbnail Provider');
  await regSet(`${clsid}\\InprocServer32`, null, dst);
  await regSet(`${clsid}\\InprocServer32`, 'ThreadingModel', 'Both');
  await regSet(`HKCU\\Software\\Classes\\SystemFileAssociations\\.pdf\\ShellEx\\${THUMB_HANDLER_IID}`, null, THUMB_CLSID);
  await regSet(`HKCU\\Software\\Classes\\${PROGID}\\ShellEx\\${THUMB_HANDLER_IID}`, null, THUMB_CLSID);
  return true;
}

/** Avisa al Explorador de que cambiaron las asociaciones (SHCNE_ASSOCCHANGED) para refrescar iconos/miniaturas */
async function notifyShell() {
  const ps =
    "Add-Type -MemberDefinition '[DllImport(\"shell32.dll\")] public static extern void SHChangeNotify(int e,int f,IntPtr a,IntPtr b);' -Name N -Namespace W; [W.N]::SHChangeNotify(0x08000000,0,[IntPtr]::Zero,[IntPtr]::Zero)";
  try {
    await run('powershell', ['-NoProfile', '-NonInteractive', '-Command', ps]);
  } catch {
    /* no crítico */
  }
}

/** Escribe todas las claves de asociación. Es idempotente: se puede repetir sin problema. */
async function registerFileAssociation() {
  const exe = exePath();
  const exeName = path.basename(exe);
  const cmd = `"${exe}" "%1"`;
  const classes = 'HKCU\\Software\\Classes';

  // ProgID: nombre del tipo de archivo, icono y comando de apertura
  await regSet(`${classes}\\${PROGID}`, null, 'Documento PDF');
  await regSet(`${classes}\\${PROGID}\\DefaultIcon`, null, `${exe},0`);
  await regSet(`${classes}\\${PROGID}\\shell\\open`, null, `Abrir con ${APP_NAME}`);
  await regSet(`${classes}\\${PROGID}\\shell\\open\\command`, null, cmd);

  // Aparece en «Abrir con»
  await regSet(`${classes}\\.pdf\\OpenWithProgids`, PROGID, '', 'REG_NONE');
  await regSet(`${classes}\\Applications\\${exeName}`, 'FriendlyAppName', APP_NAME);
  await regSet(`${classes}\\Applications\\${exeName}\\shell\\open\\command`, null, cmd);
  await regSet(`${classes}\\Applications\\${exeName}\\SupportedTypes`, '.pdf', '');

  // Capabilities: permite elegirla como predeterminada en Configuración → Aplicaciones predeterminadas
  await regSet('HKCU\\Software\\LumenPDF\\Capabilities', 'ApplicationName', APP_NAME);
  await regSet('HKCU\\Software\\LumenPDF\\Capabilities', 'ApplicationDescription', 'Visor y editor de PDF');
  await regSet('HKCU\\Software\\LumenPDF\\Capabilities\\FileAssociations', '.pdf', PROGID);
  await regSet('HKCU\\Software\\RegisteredApplications', APP_NAME, 'Software\\LumenPDF\\Capabilities');

  const thumbs = await registerThumbnails();
  await notifyShell();
  writeSettings({ registeredExe: exe });
  return { thumbs };
}

/** Si el usuario movió el .exe portable, las claves apuntan a la ruta vieja: se actualizan en silencio */
async function refreshRegistrationIfMoved() {
  if (!IS_WIN) return;
  const s = readSettings();
  if (s.registeredExe && s.registeredExe !== exePath()) {
    try {
      await registerFileAssociation();
    } catch {
      /* no crítico */
    }
  }
}

handle('default-status', async () => ({
  supported: IS_WIN,
  isDefault: await isDefaultPdfHandler(),
  asked: !!readSettings().defaultAsked,
  thumbnails: !!bundledThumbDll(),
}));

handle('default-dismiss', () => {
  writeSettings({ defaultAsked: true });
});

handle('default-register', async () => {
  if (!IS_WIN) return { ok: false, thumbnails: false, error: 'Solo disponible en Windows' };
  try {
    const { thumbs } = await registerFileAssociation();
    writeSettings({ defaultAsked: true });
    // Windows 10/11 no permite fijar el predeterminado por código: se abre su pantalla de confirmación
    await shell.openExternal(`ms-settings:defaultapps?registeredAppUser=${encodeURIComponent(APP_NAME)}`);
    return { ok: true, thumbnails: thumbs };
  } catch (e) {
    return { ok: false, thumbnails: false, error: `No se pudo registrar: ${e.message}` };
  }
});

/* ------------------------------------------------------------------ */
/*  Ventana                                                            */
/* ------------------------------------------------------------------ */
function createWindow() {
  win = new BrowserWindow({
    width: 1360,
    height: 860,
    minWidth: 1100,
    minHeight: 600,
    backgroundColor: '#0f1014',
    title: 'Lumen PDF',
    icon: path.join(__dirname, 'icon.png'),
    webPreferences: {
      preload: path.join(__dirname, 'preload.cjs'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
    },
  });
  Menu.setApplicationMenu(null);
  win.webContents.setWindowOpenHandler(({ url }) => {
    openExternalUrl(url);
    return { action: 'deny' };
  });
  win.webContents.on('will-navigate', (event, url) => {
    if (!isAppUrl(url)) {
      event.preventDefault();
      openExternalUrl(url);
    }
  });
  win.webContents.on('will-prevent-unload', (event) => {
    if (allowClose) {
      event.preventDefault();
      return;
    }
    const choice = dialog.showMessageBoxSync(win, {
      type: 'question',
      buttons: ['Guardar y cerrar', 'Descartar y cerrar', 'Cancelar'],
      defaultId: 0,
      cancelId: 2,
      noLink: true,
      title: 'Cambios sin guardar',
      message: 'Hay cambios sin guardar en el documento.',
      detail: 'Guárdalos antes de cerrar, descártalos o vuelve al documento.',
    });
    if (choice === 1) {
      allowClose = true;
      event.preventDefault();
    } else if (choice === 0) {
      win.webContents.send('save-and-close');
    }
  });
  if (isDev) win.loadURL('http://localhost:5173');
  else win.loadFile(path.join(__dirname, '..', 'dist', 'index.html'));
  win.webContents.on('did-finish-load', () => {
    if (pendingPath) {
      win.webContents.send('open-path', pendingPath);
      pendingPath = null;
    }
  });
}

ipcMain.on('close-after-save', (event) => {
  if (!win || event.sender !== win.webContents) return;
  allowClose = true;
  win.close();
});

const lock = app.requestSingleInstanceLock();
if (!lock) app.quit();
app.on('second-instance', (_e, argv) => {
  const p = argv.find((a, i) => i > 0 && /\.pdf$/i.test(a));
  if (win) {
    if (win.isMinimized()) win.restore();
    win.focus();
    if (p) {
      grantAccess(p);
      win.webContents.send('open-path', p);
    }
  }
});
app.on('open-file', (e, p) => {
  e.preventDefault();
  if (win) {
    grantAccess(p);
    win.webContents.send('open-path', p);
  } else pendingPath = p;
});

app.whenReady().then(() => {
  const recent = readSettings().recentPaths;
  if (Array.isArray(recent)) recent.forEach(addReadablePath);
  if (pendingPath) grantAccess(pendingPath);
  createWindow();
  void refreshRegistrationIfMoved();
});
app.on('window-all-closed', () => process.platform !== 'darwin' && app.quit());

/* ------------------------------------------------------------------ */
/*  Archivos                                                           */
/* ------------------------------------------------------------------ */
const pdfFilter = [{ name: 'PDF', extensions: ['pdf'] }];

handle('open-pdf', async () => {
  const r = await dialog.showOpenDialog(win, { properties: ['openFile'], filters: pdfFilter });
  if (r.canceled || !r.filePaths[0]) return null;
  const p = r.filePaths[0];
  const data = await fs.readFile(p);
  grantAccess(p);
  return { name: path.basename(p), path: p, data };
});
handle('read-path', async (_e, p) => {
  if (typeof p !== 'string' || !readablePaths.has(pathKey(p))) throw new Error('No se puede abrir una ruta no autorizada');
  const abs = readablePaths.get(pathKey(p));
  const data = await fs.readFile(abs);
  grantAccess(abs);
  return { name: path.basename(abs), path: abs, data };
});
handle('save-file', async (_e, name, data) => {
  const r = await dialog.showSaveDialog(win, { defaultPath: name, filters: pdfFilter });
  if (r.canceled || !r.filePath) return null;
  await fs.writeFile(r.filePath, Buffer.from(data));
  grantAccess(r.filePath);
  return r.filePath;
});
handle('write-path', async (_e, p, data) => {
  if (typeof p !== 'string' || !writablePaths.has(pathKey(p))) throw new Error('No se puede escribir en una ruta no autorizada');
  await fs.writeFile(p, Buffer.from(data));
});
/* ------------------------------------------------------------------ */
/*  Impresión: el visor de impresión de la app ya distribuyó las hojas */
/*  (selección de páginas, N por hoja, escala, márgenes, color…) y     */
/*  envía una imagen por hoja. Aquí solo se manda a la impresora.      */
/* ------------------------------------------------------------------ */
handle('list-printers', async () => {
  try {
    const list = await win.webContents.getPrintersAsync();
    return list.map((p) => ({ name: p.name, displayName: p.displayName || p.name, isDefault: !!p.isDefault }));
  } catch {
    return [];
  }
});

handle('print-job', async (_e, job) => {
  if (
    !job ||
    !Array.isArray(job.images) ||
    !['jpg', 'png'].includes(job.ext) ||
    !Number.isFinite(job.widthMm) ||
    !Number.isFinite(job.heightMm) ||
    job.widthMm <= 0 ||
    job.heightMm <= 0
  ) {
    return { ok: false, error: 'Trabajo de impresión no válido' };
  }
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'lumen-print-'));
  let pw = null;
  try {
    const names = [];
    for (let i = 0; i < job.images.length; i++) {
      const n = `sheet${i}.${job.ext}`;
      await fs.writeFile(path.join(dir, n), Buffer.from(job.images[i]));
      names.push(n);
    }
    const w = job.widthMm.toFixed(2);
    const h = job.heightMm.toFixed(2);
    const html =
      `<!doctype html><html><head><meta charset="utf-8"><style>` +
      `@page{size:${w}mm ${h}mm;margin:0}html,body{margin:0;padding:0}` +
      `img{display:block;width:${w}mm;height:${h}mm;break-after:page;page-break-after:always}` +
      `img:last-child{break-after:auto;page-break-after:auto}</style></head><body>` +
      names.map((n) => `<img src="${n}">`).join('') +
      `</body></html>`;
    await fs.writeFile(path.join(dir, 'print.html'), html);

    pw = new BrowserWindow({ show: false, webPreferences: { sandbox: true, contextIsolation: true } });
    await pw.loadFile(path.join(dir, 'print.html'));

    const lo = Math.min(job.widthMm, job.heightMm);
    const hi = Math.max(job.widthMm, job.heightMm);
    const options = {
      silent: !!job.silent,
      printBackground: true,
      color: !!job.color,
      landscape: job.widthMm > job.heightMm,
      copies: Math.max(1, job.copies | 0),
      collate: !!job.collate,
      duplexMode: job.duplex === 'long' ? 'longEdge' : job.duplex === 'short' ? 'shortEdge' : 'simplex',
      margins: { marginType: 'none' },
      pageSize: { width: Math.round(lo * 1000), height: Math.round(hi * 1000) }, // micras, siempre vertical
    };
    if (job.printer) options.deviceName = job.printer;

    return await new Promise((resolve) => {
      pw.webContents.print(options, (ok, reason) => {
        const cancelled = !ok && /cancel/i.test(reason || '');
        resolve({ ok, cancelled, error: ok || cancelled ? undefined : reason || 'La impresora rechazó el trabajo' });
      });
    });
  } catch (e) {
    return { ok: false, error: e.message };
  } finally {
    setTimeout(() => {
      if (pw && !pw.isDestroyed()) pw.destroy();
      fs.rm(dir, { recursive: true, force: true }).catch(() => {});
    }, 60_000);
  }
});
