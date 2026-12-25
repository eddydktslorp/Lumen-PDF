// Regenera build/icon.ico, build/icon.png y electron/icon.png desde build/icon.svg.
// Uso: npm run icons
import sharp from 'sharp';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const normal = fs.readFileSync(path.join(root, 'build/icon.svg'), 'utf8');

// Variantes por tamaño (mismos niveles de detalle que src/design/Logo.tsx)
const medium = normal // 48 px: trazo medio
  .replace('scale(0.72)', 'scale(0.76)')
  .replace(/stroke-width="17\.2"/, 'stroke-width="26"')
  .replace(/(<line [^>]*stroke-width=)"24"/g, '$1"32"');
const tiny = normal // 16, 24 y 32 px: solo ojo, trazo grueso
  .replace('scale(0.72)', 'scale(0.95)')
  .replace(/stroke-width="17\.2"/, 'stroke-width="42"')
  .replace(/stroke-width="49\.5"/, 'stroke-width="56"')
  .replace(/\s*<line [^>]*\/>/g, '');
const variant = (s) => (s <= 32 ? tiny : s <= 56 ? medium : normal);
const render = (svg, size) => sharp(Buffer.from(svg)).resize(size, size, { fit: 'fill' }).png({ compressionLevel: 9 }).toBuffer();

const sizes = [16, 24, 32, 48, 64, 128, 256];
const png = {};
for (const size of sizes) png[size] = await render(variant(size), size);

fs.writeFileSync(path.join(root, 'electron/icon.png'), png[256]);
fs.writeFileSync(path.join(root, 'build/icon.png'), png[256]);

// ICO con imágenes PNG incrustadas
const head = Buffer.alloc(6);
head.writeUInt16LE(1, 2);
head.writeUInt16LE(sizes.length, 4);
let offset = 6 + 16 * sizes.length;
const entries = [];
for (const size of sizes) {
  const entry = Buffer.alloc(16);
  entry[0] = entry[1] = size >= 256 ? 0 : size;
  entry.writeUInt16LE(1, 4);
  entry.writeUInt16LE(32, 6);
  entry.writeUInt32LE(png[size].length, 8);
  entry.writeUInt32LE(offset, 12);
  entries.push(entry);
  offset += png[size].length;
}
fs.writeFileSync(path.join(root, 'build/icon.ico'), Buffer.concat([head, ...entries, ...sizes.map((s) => png[s])]));
console.log('Iconos generados con sharp');
