const { app, BrowserWindow, ipcMain, dialog, Menu, shell, net, Tray, nativeImage } = require('electron');
const fs = require('node:fs/promises');
const fsSync = require('node:fs');
const path = require('node:path');
const os = require('node:os');
const { execFile, execFileSync, spawn } = require('node:child_process');
const { Readable, Transform } = require('node:stream');
const { pipeline } = require('node:stream/promises');
const { OWNER_REPO, validateManifest, isNewer, selectPlatform } = require('./updater-core.cjs');
const registerHandler = ipcMain.handle.bind(ipcMain);

const isDev = !!process.env.VITE_DEV;
const IS_WIN = process.platform === 'win32';
const PROGID = 'LumenPDF.Document';
const APP_NAME = 'Lumen PDF';
const THUMB_CLSID = '{7B1C6E3A-2D41-4B8E-9C55-5A3F0E8D1A42}'; // debe coincidir con native/thumbnail-provider/LumenThumb.cpp
const THUMB_HANDLER_IID = '{e357fccd-a995-4576-b01f-234630154e96}'; // IThumbnailProvider

let win = null;
let tray = null;
let pendingPath = process.argv.find((a, i) => i > 0 && /\.pdf$/i.test(a)) ?? null;
let allowClose = false;
const launchedHidden = process.argv.includes('--hidden');
const readablePaths = new Map();
const writablePaths = new Set();
const pathKey = (p) => (IS_WIN ? path.resolve(p).toLowerCase() : path.resolve(p));

app.setAppUserModelId('com.lumenpdf.app');

/* ------------------------------------------------------------------ */
/*  Ajustes persistentes (userData/settings.json)                      */
/* ------------------------------------------------------------------ */
const settingsFile = () => path.join(app.getPath('userData'), 'settings.json');
function readSettings() {
  for (const file of [settingsFile(), `${settingsFile()}.bak`]) {
    try {
      const parsed = JSON.parse(fsSync.readFileSync(file, 'utf8'));
      if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) return parsed;
    } catch {
      /* se intenta con la copia de respaldo */
    }
  }
  return {};
}
function writeSettings(patch) {
  const next = { ...readSettings(), ...patch };
  const file = settingsFile();
  const tmp = `${file}.${process.pid}.${Date.now()}.tmp`;
  try {
    fsSync.mkdirSync(path.dirname(file), { recursive: true });
    if (fsSync.existsSync(file)) fsSync.copyFileSync(file, `${file}.bak`);
    // Escribir y renombrar evita dejar settings.json truncado si la app se cierra a mitad.
    fsSync.writeFileSync(tmp, JSON.stringify(next, null, 2), { encoding: 'utf8', mode: 0o600 });
    fsSync.renameSync(tmp, file);
  } catch {
    try {
      fsSync.rmSync(tmp, { force: true });
    } catch {
      /* sin permisos de escritura: se ignora */
    }
  }
  return next;
}

function startupExecutable() {
  // En el portable, execPath apunta a la extracción temporal; el inicio debe usar el .exe original.
  return process.env.PORTABLE_EXECUTABLE_FILE || process.execPath;
}

function autoStartSupported() {
  return app.isPackaged && process.platform === 'win32';
}

const AUTO_START_REG_KEY = 'HKCU\\Software\\Microsoft\\Windows\\CurrentVersion\\Run';
const AUTO_START_NAME = 'Lumen PDF';
const startupFolder = () => path.join(
  app.getPath('appData'),
  'Microsoft', 'Windows', 'Start Menu', 'Programs', 'Startup',
);
const startupLauncher = () => path.join(startupFolder(), 'Lumen PDF.vbs');

function removeStartupLauncher() {
  try {
    fsSync.rmSync(startupLauncher(), { force: true });
  } catch (error) {
    if (error?.code !== 'ENOENT') throw error;
  }
}

function writeStartupLauncher(hidden) {
  // Respaldo cuando Windows bloquea HKCU\...\Run (por ejemplo, por política).
  // El lanzador usa el .exe original del portable, no la extracción temporal.
  const exe = startupExecutable().replace(/"/g, '');
  const args = hidden ? ' --hidden' : '';
  const script = [
    'Set shell = CreateObject("WScript.Shell")',
    `shell.Run Chr(34) & "${exe}" & Chr(34)${args ? ` & "${args}"` : ''}, ${hidden ? 0 : 1}, False`,
    '',
  ].join('\r\n');
  fsSync.mkdirSync(startupFolder(), { recursive: true });
  fsSync.writeFileSync(startupLauncher(), `\uFEFF${script}`, 'utf16le');
}

function applyAutoStart(enabled, hidden) {
  if (!autoStartSupported()) return;
  let registryUpdated = false;
  try {
    if (enabled) {
      const command = `"${startupExecutable()}"${hidden ? ' --hidden' : ''}`;
      execFileSync(
        'reg.exe',
        ['add', AUTO_START_REG_KEY, '/v', AUTO_START_NAME, '/t', 'REG_SZ', '/d', command, '/f'],
        { windowsHide: true, encoding: 'utf8' },
      );
    } else {
      try {
        execFileSync('reg.exe', ['delete', AUTO_START_REG_KEY, '/v', AUTO_START_NAME, '/f'], {
          windowsHide: true,
          stdio: 'ignore',
        });
      } catch {
        /* La entrada ya no existe: desactivar es idempotente. */
      }
    }
    registryUpdated = true;
  } catch (error) {
    console.warn('El registro de inicio no está disponible; se intentará con la carpeta Inicio:', error?.message || error);
  }
  try {
    if (enabled && !registryUpdated) writeStartupLauncher(hidden);
    else removeStartupLauncher();
  } catch (error) {
    console.error('No se pudo actualizar el inicio automático:', error);
    throw new Error('Windows no permitió cambiar el inicio automático.');
  }
}

function autoStartState() {
  const saved = readSettings();
  return {
    supported: autoStartSupported(),
    enabled: saved.autoStart === true,
    hidden: saved.autoStartHidden === true,
  };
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

handle('auto-start-get', () => autoStartState());
handle('auto-start-set', (_event, value) => {
  const enabled = value?.enabled === true;
  const hidden = enabled && value?.hidden === true;
  if (autoStartSupported()) {
    applyAutoStart(enabled, hidden);
    writeSettings({ autoStart: enabled, autoStartHidden: hidden });
  }
  return autoStartState();
});

const EXTERNAL_PROTOCOLS = new Set(['http:', 'https:', 'mailto:']);

async function openExternalUrl(raw) {
  try {
    const url = new URL(raw);
    if (!EXTERNAL_PROTOCOLS.has(url.protocol)) return false;
    await shell.openExternal(url.href);
    return true;
  } catch {
    return false;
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

/* ------------------------------------------------------------------ */
/*  Actualizaciones: consulta → consentimiento → descarga verificada → */
/*  instalación explícita. Solo se acepta un manifiesto del repo.      */
/* ------------------------------------------------------------------ */
const UPDATER_MANIFEST_URL = `https://github.com/${OWNER_REPO}/releases/latest/download/latest.json`;
let availableManifest = null;

function initialUpdaterState(status = 'idle') {
  return {
    status,
    currentVersion: app.getVersion(),
    latestVersion: null,
    notes: '',
    releaseUrl: '',
    assetName: '',
    size: 0,
    progress: null,
    downloadedPath: null,
    checkedAt: null,
    error: null,
  };
}

let updaterState = initialUpdaterState();

function broadcastUpdater() {
  updaterState.currentVersion = app.getVersion();
  if (win && !win.isDestroyed()) win.webContents.send('updater-status', { ...updaterState });
  return { ...updaterState };
}

function updaterErrorMessage(error, fallback) {
  const text = error && typeof error.message === 'string' ? error.message.slice(0, 240) : '';
  return text || fallback;
}

function bundledCore() {
  const exe = process.platform === 'win32' ? 'lumen-core.exe' : 'lumen-core';
  const candidates = [
    path.join(process.resourcesPath || '', 'native', exe),
    path.join(__dirname, '..', 'native', 'bin', exe),
    path.join(__dirname, '..', 'native', 'lumen-core', 'target', 'release', exe),
  ];
  return candidates.find((candidate) => fsSync.existsSync(candidate)) ?? null;
}

function verifyFileIntegrity(file, expectedHash) {
  return new Promise((resolve, reject) => {
    const core = bundledCore();
    if (!core) {
      reject(new Error('Falta el verificador local lumen-core. Vuelve a instalar Lumen PDF.'));
      return;
    }
    execFile(
      core,
      ['verify', '--file', file, '--sha256', expectedHash],
      { windowsHide: true, timeout: 180_000, maxBuffer: 1024 * 1024 },
      (error, stdout) => {
        let result = null;
        try {
          const lines = String(stdout || '').trim().split(/\r?\n/);
          result = JSON.parse(lines[lines.length - 1] || '');
        } catch {
          /* se informa como fallo de verificación */
        }
        if (error) {
          reject(new Error(
            result?.error === 'hash-mismatch'
              ? 'El archivo descargado no superó la verificación de integridad.'
              : 'No se pudo verificar la actualización descargada.',
          ));
          return;
        }
        if (!result || result.ok !== true) {
          reject(new Error('No se pudo verificar la actualización descargada.'));
          return;
        }
        resolve(result);
      },
    );
  });
}

async function fetchUpdateManifest() {
  const response = await net.fetch(UPDATER_MANIFEST_URL, {
    headers: { 'Cache-Control': 'no-cache' },
    redirect: 'follow',
  });
  if (!response.ok) throw new Error(`GitHub respondió ${response.status}.`);
  let raw;
  try {
    raw = await response.json();
  } catch {
    throw new Error('El manifiesto publicado no es JSON válido.');
  }
  return validateManifest(raw);
}

handle('updater-status', () => ({ ...updaterState, currentVersion: app.getVersion() }));

handle('updater-check', async () => {
  if (updaterState.status === 'downloading' || updaterState.status === 'installing') return { ...updaterState };
  availableManifest = null;
  updaterState = initialUpdaterState('checking');
  updaterState.checkedAt = new Date().toISOString();
  broadcastUpdater();
  try {
    const manifest = await fetchUpdateManifest();
    Object.assign(updaterState, {
      latestVersion: manifest.version,
      notes: manifest.notes,
      releaseUrl: manifest.releaseUrl,
    });
    if (!isNewer(manifest.version, app.getVersion())) {
      updaterState.status = 'up-to-date';
      return broadcastUpdater();
    }
    const asset = selectPlatform(manifest);
    if (!asset) {
      updaterState.status = 'error';
      updaterState.error = 'No hay una actualización automática para esta plataforma. Consulta la página de descargas.';
      return broadcastUpdater();
    }
    availableManifest = manifest;
    Object.assign(updaterState, {
      status: 'available',
      assetName: asset.asset,
      size: asset.size,
    });
    return broadcastUpdater();
  } catch (error) {
    updaterState.status = 'error';
    updaterState.error = `No se pudo comprobar la actualización: ${updaterErrorMessage(error, 'error de red')}`;
    return broadcastUpdater();
  }
});

handle('updater-download', async () => {
  if (updaterState.status !== 'available' || !availableManifest) return { ...updaterState };
  const asset = availableManifest.platforms['windows-x64'];
  updaterState.status = 'downloading';
  updaterState.progress = 0;
  updaterState.error = null;
  updaterState.downloadedPath = null;
  broadcastUpdater();

  const dir = path.join(app.getPath('userData'), 'updates');
  const finalPath = path.join(dir, asset.asset);
  const tempPath = `${finalPath}.part`;
  try {
    await fs.mkdir(dir, { recursive: true });
    await fs.rm(tempPath, { force: true });
    const response = await net.fetch(asset.url, { redirect: 'follow' });
    if (!response.ok || !response.body) throw new Error(`GitHub respondió ${response.status}.`);

    let received = 0;
    let lastProgress = 0;
    const meter = new Transform({
      transform(chunk, _encoding, callback) {
        received += chunk.length;
        const now = Date.now();
        if (now - lastProgress >= 160) {
          lastProgress = now;
          updaterState.progress = Math.min(99, Math.round((received / asset.size) * 100));
          broadcastUpdater();
        }
        callback(null, chunk);
      },
    });
    await pipeline(Readable.fromWeb(response.body), meter, fsSync.createWriteStream(tempPath, { mode: 0o600 }));
    if (received !== asset.size) {
      throw new Error(`El archivo descargado mide ${received} bytes; se esperaban ${asset.size}.`);
    }
    await verifyFileIntegrity(tempPath, asset.sha256);
    await fs.rm(finalPath, { force: true });
    await fs.rename(tempPath, finalPath);
    Object.assign(updaterState, { status: 'downloaded', progress: 100, downloadedPath: finalPath });
    return broadcastUpdater();
  } catch (error) {
    await fs.rm(tempPath, { force: true }).catch(() => {});
    Object.assign(updaterState, {
      status: 'available',
      progress: null,
      error: `No se pudo descargar la actualización: ${updaterErrorMessage(error, 'error de red')}`,
    });
    return broadcastUpdater();
  }
});

async function scheduleUpdateInstall() {
  if (!IS_WIN) throw new Error('La instalación automática de la actualización solo está disponible en Windows.');
  const source = updaterState.downloadedPath;
  const destination = exePath();
  if (!source || !fsSync.existsSync(source)) throw new Error('Vuelve a descargar la actualización.');
  if (!/\.exe$/i.test(destination)) throw new Error('No se encontró el ejecutable de Lumen PDF.');
  const dir = path.dirname(source);
  const scriptPath = path.join(dir, `apply-update-${Date.now()}.ps1`);
  const quote = (value) => `'${String(value).replace(/'/g, "''")}'`;
  // El script se ejecuta fuera de la app: espera a que salga, reemplaza el portable
  // (reintentando si antivirus lo bloquea un instante) y abre la versión nueva.
  const script = [
    '$ErrorActionPreference = "Stop"',
    `$lumenPid = ${process.pid}`,
    'for ($i = 0; $i -lt 90; $i++) { if (-not (Get-Process -Id $lumenPid -ErrorAction SilentlyContinue)) { break }; Start-Sleep -Milliseconds 500 }',
    `for ($i = 0; $i -lt 120; $i++) { try { Copy-Item -LiteralPath ${quote(source)} -Destination ${quote(destination)} -Force -ErrorAction Stop; break } catch { if ($i -eq 119) { throw }; Start-Sleep -Milliseconds 500 } }`,
    `Start-Process -FilePath ${quote(destination)}`,
    'Remove-Item -LiteralPath $PSCommandPath -Force -ErrorAction SilentlyContinue',
    `Remove-Item -LiteralPath ${quote(source)} -Force -ErrorAction SilentlyContinue`,
  ].join('\r\n');
  await fs.writeFile(scriptPath, script, { encoding: 'utf8' });
  const child = spawn(
    'powershell.exe',
    ['-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass', '-File', scriptPath],
    { detached: true, stdio: 'ignore', windowsHide: true },
  );
  child.unref();
}

handle('updater-install', async () => {
  if (updaterState.status !== 'downloaded' || !updaterState.downloadedPath) {
    return { ok: false, error: 'Primero descarga la actualización.' };
  }
  try {
    // El clic explícito en «Instalar y reiniciar» es el consentimiento: la ventana
    // ya no debe quedar atrapada en el diálogo de cambios sin guardar.
    await scheduleUpdateInstall();
    Object.assign(updaterState, { status: 'installing', error: null });
    broadcastUpdater();
    allowClose = true;
    setTimeout(() => app.quit(), 350);
    return { ok: true };
  } catch (error) {
    Object.assign(updaterState, {
      status: 'downloaded',
      error: updaterErrorMessage(error, 'No se pudo preparar la instalación.'),
    });
    broadcastUpdater();
    return { ok: false, error: updaterState.error };
  }
});

handle('open-external', async (_event, raw) => {
  if (typeof raw !== 'string' || raw.length > 2048) return false;
  return openExternalUrl(raw);
});

handle('save-download', async (_event, name, data) => {
  if (!ArrayBuffer.isView(data) || data.byteLength > 32 * 1024 * 1024) {
    throw new Error('Descarga no válida.');
  }
  const original = typeof name === 'string' ? path.basename(name.replace(/\\/g, '/')) : 'descarga';
  let safe = original.replace(/[<>:"/\\|?*\u0000-\u001f]/g, '_').trim().slice(0, 120) || 'descarga';
  if (/^(con|prn|aux|nul|com[1-9]|lpt[1-9])(\..*)?$/i.test(safe)) safe = `lumen-${safe}`;
  const extension = path.extname(safe);
  const stem = safe.slice(0, safe.length - extension.length) || 'descarga';
  const directory = app.getPath('downloads');
  await fs.mkdir(directory, { recursive: true });
  let destination = path.join(directory, safe);
  for (let n = 2; fsSync.existsSync(destination) && n < 1000; n += 1) {
    destination = path.join(directory, `${stem} (${n})${extension}`);
  }
  await fs.writeFile(destination, Buffer.from(data.buffer, data.byteOffset, data.byteLength));
  return destination;
});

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
function createWindow(visible = true) {
  win = new BrowserWindow({
    width: 1360,
    height: 860,
    minWidth: 1100,
    minHeight: 600,
    backgroundColor: '#0f1014',
    show: visible,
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
    showMainWindow();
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

function showMainWindow() {
  if (!win || win.isDestroyed()) {
    createWindow();
    return;
  }
  if (win.isMinimized()) win.restore();
  win.show();
  win.focus();
}

function createTray() {
  if (tray) return;
  try {
    tray = new Tray(nativeImage.createFromPath(path.join(__dirname, 'icon.png')));
    tray.setToolTip(APP_NAME);
    tray.setContextMenu(Menu.buildFromTemplate([
      { label: 'Abrir Lumen PDF', click: showMainWindow },
      {
        label: 'Salir',
        click: () => {
          showMainWindow();
          app.quit();
        },
      },
    ]));
    tray.on('double-click', showMainWindow);
  } catch {
    tray = null;
  }
}

app.whenReady().then(() => {
  const saved = readSettings();
  const recent = saved.recentPaths;
  if (Array.isArray(recent)) recent.forEach(addReadablePath);
  if (pendingPath) grantAccess(pendingPath);
  createWindow(!launchedHidden);
  createTray();
  if (saved.autoStart === true) applyAutoStart(true, saved.autoStartHidden === true);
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
