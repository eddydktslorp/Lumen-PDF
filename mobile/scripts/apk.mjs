// Compila el APK/AAB desde VS Code:  npm run apk | apk:release | aab
// Requisitos: Node 18+, JDK 17+ y Android SDK (ANDROID_HOME). Ver README.md.
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const kind = process.argv[2] ?? 'debug';
const win = process.platform === 'win32';
const sh = (cmd, args, cwd = root) => {
  console.log(`\n▶ ${cmd} ${args.join(' ')}`);
  const r = spawnSync(cmd, args, { cwd, stdio: 'inherit', shell: win });
  if (r.status !== 0) {
    console.error(`\n✖ Falló: ${cmd} ${args.join(' ')}`);
    process.exit(r.status ?? 1);
  }
};

// 1) Android SDK: variable de entorno o ubicación por defecto de Android Studio
const home = process.env.USERPROFILE || process.env.HOME || '';
const candidates = [
  process.env.ANDROID_HOME,
  process.env.ANDROID_SDK_ROOT,
  process.env.LOCALAPPDATA && path.join(process.env.LOCALAPPDATA, 'Android', 'Sdk'),
  path.join(home, 'AppData', 'Local', 'Android', 'Sdk'),
  path.join(home, 'Library', 'Android', 'sdk'),
  path.join(home, 'Android', 'Sdk'),
].filter(Boolean);
const sdk = candidates.find((d) => fs.existsSync(path.join(d, 'platforms')) || fs.existsSync(path.join(d, 'platform-tools')));
const lp = path.join(root, 'android/local.properties');
if (!sdk) {
  console.error('✖ No se encontró el Android SDK. Se buscó en:\n  ' + candidates.join('\n  ') + '\n\n  En Android Studio: More Actions → SDK Manager, copia "Android SDK Location" y define ANDROID_HOME con esa ruta.');
  process.exit(1);
}
process.env.ANDROID_HOME = sdk;
console.log('SDK: ' + sdk);
if (fs.existsSync(path.join(root, 'android'))) fs.writeFileSync(lp, `sdk.dir=${sdk.replace(/\\/g, '\\\\')}\n`);
if (!fs.existsSync(path.join(root, 'android'))) {
  sh('npx', ['cap', 'add', 'android']);
  fs.writeFileSync(lp, `sdk.dir=${sdk.replace(/\\/g, '\\\\')}\n`);
}

// 2) Web → Android
sh('npm', ['run', 'build']);
sh('node', ['scripts/make-icons.mjs']);
sh('npx', ['cap', 'sync', 'android']);
sh('node', ['scripts/patch-android.mjs']);

// 2b) Java: Gradle/AGP 8 necesitan JDK 17+. Si JAVA_HOME es antiguo o no existe, se usa el JDK (JBR) de Android Studio.
const javaMajor = (home) => {
  try {
    const rel = fs.readFileSync(path.join(home, 'release'), 'utf8');
    const v = /JAVA_VERSION="?([\d.]+)/.exec(rel)?.[1] ?? '';
    return v.startsWith('1.') ? Number(v.split('.')[1]) : Number(v.split('.')[0]);
  } catch {
    return 0;
  }
};
const pf = [process.env.ProgramFiles, process.env['ProgramFiles(x86)'], 'C:\\Program Files'].filter(Boolean);
const jdkCandidates = [
  process.env.JAVA_HOME,
  ...pf.flatMap((p) => ['Android/Android Studio/jbr', 'Android/Android Studio1/jbr', 'Android/Android Studio/jre'].map((d) => path.join(p, d))),
  process.env.LOCALAPPDATA && path.join(process.env.LOCALAPPDATA, 'Programs', 'Android Studio', 'jbr'),
  '/Applications/Android Studio.app/Contents/jbr/Contents/Home',
  '/opt/android-studio/jbr',
].filter(Boolean);
const jdk = jdkCandidates.find((d) => javaMajor(d) === 17);
if (!jdk) {
  console.error('✖ Se necesita JDK 17 para este Gradle 8.2.1. Instala JDK 17 (Temurin) o define JAVA_HOME con esa versión.\n  Se buscó en:\n  ' + jdkCandidates.join('\n  '));
  process.exit(1);
}
process.env.JAVA_HOME = jdk;
process.env.PATH = path.join(jdk, 'bin') + path.delimiter + process.env.PATH;
console.log(`JDK ${javaMajor(jdk)}: ${jdk}`);

// 3) Gradle
const gradlew = win ? 'gradlew.bat' : './gradlew';
const A = path.join(root, 'android');
if (!win) fs.chmodSync(path.join(A, 'gradlew'), 0o755);
const task = { debug: 'assembleDebug', release: 'assembleRelease', bundle: 'bundleRelease' }[kind] ?? 'assembleDebug';
spawnSync(gradlew, ['--stop'], { cwd: A, stdio: 'ignore', shell: win });
sh(gradlew, [task], A);

// 4) Resultado
const out = {
  assembleDebug: 'android/app/build/outputs/apk/debug/app-debug.apk',
  assembleRelease: 'android/app/build/outputs/apk/release/' + (fs.existsSync(path.join(root, 'android/keystore.properties')) ? 'app-release.apk' : 'app-release-unsigned.apk'),
  bundleRelease: 'android/app/build/outputs/bundle/release/app-release.aab',
}[task];
console.log(`\n✔ Listo: ${out}`);
if (task === 'assembleRelease' && out.includes('unsigned')) console.log('  (sin firmar: crea android/keystore.properties para firmarlo, ver README)');
