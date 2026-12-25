// Aplica las personalizaciones nativas sobre android/ (idempotente). Se ejecuta tras `cap add android` y `cap sync`.
//  · AndroidManifest (abrir/compartir PDF) · plugin Java de impresión · MainActivity
//  · firma de release (keystore.properties) · nombre de versión desde package.json
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const A = path.join(root, 'android');
if (!fs.existsSync(A)) {
  console.error('No existe android/. Ejecuta primero: npm run android:add');
  process.exit(1);
}
const java = path.join(A, 'app/src/main/java/com/lumenpdf/app');
fs.mkdirSync(java, { recursive: true });
fs.copyFileSync(path.join(root, 'native-android/LumenNativePlugin.java'), path.join(java, 'LumenNativePlugin.java'));
fs.copyFileSync(path.join(root, 'native-android/MainActivity.java'), path.join(java, 'MainActivity.java'));
fs.copyFileSync(path.join(root, 'native-android/AndroidManifest.xml'), path.join(A, 'app/src/main/AndroidManifest.xml'));

// build.gradle: versión + firma de release opcional
const gp = path.join(A, 'app/build.gradle');
let g = fs.readFileSync(gp, 'utf8');
const pkg = JSON.parse(fs.readFileSync(path.join(root, 'package.json'), 'utf8'));
const [maj, min, pat] = pkg.version.split('.').map(Number);
g = g.replace(/versionCode \d+/, `versionCode ${maj * 10000 + min * 100 + pat + 1}`).replace(/versionName "[^"]*"/, `versionName "${pkg.version}"`);
if (!g.includes('keystore.properties')) {
  g = g.replace('android {', `def keystoreProps = new Properties()
def keystoreFile = rootProject.file('keystore.properties')
if (keystoreFile.exists()) { keystoreProps.load(new FileInputStream(keystoreFile)) }

android {`);
  g = g.replace(
    '    buildTypes {',
    `    signingConfigs {
        release {
            if (keystoreFile.exists()) {
                storeFile file(keystoreProps['storeFile'])
                storePassword keystoreProps['storePassword']
                keyAlias keystoreProps['keyAlias']
                keyPassword keystoreProps['keyPassword']
            }
        }
    }
    buildTypes {`,
  );
  g = g.replace('minifyEnabled false', 'minifyEnabled false\n            if (keystoreFile.exists()) { signingConfig signingConfigs.release }');
}
fs.writeFileSync(gp, g);
console.log('Android: personalización aplicada');
