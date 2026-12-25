// Genera iconos y splash de Android desde icon-source.svg (ojo negro en círculo blanco).
// Uso: npm run icons   (usa sharp, ya incluido en devDependencies)
import sharp from 'sharp';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const res = path.join(root, 'android/app/src/main/res');
const src = fs.readFileSync(path.join(root, 'icon-source.svg'), 'utf8');
const eyeG = src.match(/<g transform[\s\S]*<\/g>/)[0];

const svg = (inner, size = 512) => Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512" width="${size}" height="${size}">${inner}</svg>`);
const scaled = (k) => eyeG.replace('scale(0.72)', `scale(${k})`);

// Icono clásico: círculo blanco + ojo
const classic = (size) => sharp(svg(`<circle cx="256" cy="256" r="256" fill="#fff"/><circle cx="256" cy="256" r="253" fill="none" stroke="#000" stroke-opacity=".14" stroke-width="6"/>${size <= 72 ? scaled(0.78).replace(/stroke-width="17\.2"/, 'stroke-width="26"') : eyeG}`, size)).png();
// Adaptive foreground: solo el ojo, dentro de la zona segura (66 % del lienzo de 108 dp)
const foreground = (size) => sharp(svg(scaled(0.50), size)).png();

const dens = { mdpi: 1, hdpi: 1.5, xhdpi: 2, xxhdpi: 3, xxxhdpi: 4 };
for (const [d, k] of Object.entries(dens)) {
  const dir = path.join(res, `mipmap-${d}`);
  fs.mkdirSync(dir, { recursive: true });
  const s = Math.round(48 * k);
  const buf = await classic(s).toBuffer();
  fs.writeFileSync(path.join(dir, 'ic_launcher.png'), buf);
  fs.writeFileSync(path.join(dir, 'ic_launcher_round.png'), buf);
  fs.writeFileSync(path.join(dir, 'ic_launcher_foreground.png'), await foreground(Math.round(108 * k)).toBuffer());
}
fs.writeFileSync(path.join(res, 'values/ic_launcher_background.xml'), '<?xml version="1.0" encoding="utf-8"?>\n<resources>\n    <color name="ic_launcher_background">#FFFFFF</color>\n</resources>\n');
const adaptive = '<?xml version="1.0" encoding="utf-8"?>\n<adaptive-icon xmlns:android="http://schemas.android.com/apk/res/android">\n    <background android:drawable="@color/ic_launcher_background"/>\n    <foreground android:drawable="@mipmap/ic_launcher_foreground"/>\n    <monochrome android:drawable="@mipmap/ic_launcher_foreground"/>\n</adaptive-icon>\n';
for (const n of ['ic_launcher.xml', 'ic_launcher_round.xml']) fs.writeFileSync(path.join(res, 'mipmap-anydpi-v26', n), adaptive);
// el drawable v24 por defecto de Capacitor tiene un fondo verde: se elimina para que mande el color blanco
for (const f of ['drawable-v24/ic_launcher_foreground.xml', 'drawable/ic_launcher_background.xml']) fs.rmSync(path.join(res, f), { force: true });

// Splash: fondo blanco + logo centrado, mismas dimensiones que los splash existentes
const splashDirs = fs.readdirSync(res).filter((d) => d.startsWith('drawable') && fs.existsSync(path.join(res, d, 'splash.png')));
for (const d of splashDirs) {
  const f = path.join(res, d, 'splash.png');
  const { width: w, height: h } = await sharp(f).metadata();
  const logo = Math.round(Math.min(w, h) * 0.34);
  const buf = await classic(512).resize(logo, logo).toBuffer();
  await sharp({ create: { width: w, height: h, channels: 4, background: '#ffffff' } }).composite([{ input: buf, gravity: 'center' }]).png().toFile(f + '.tmp');
  fs.renameSync(f + '.tmp', f);
}
// icono web (pestaña / modo desarrollo)
fs.mkdirSync(path.join(root, 'public'), { recursive: true });
fs.copyFileSync(path.join(root, 'icon-source.svg'), path.join(root, 'public/icon.svg'));
console.log('Iconos y splash generados');
