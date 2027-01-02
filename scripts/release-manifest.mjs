#!/usr/bin/env node
/* Genera updates/latest.json y artifacts/latest.json con los hashes reales de los builds.
   Uso: npm run release:manifest -- [--released-at ISO] [--windows ruta] [--android ruta] [--notes ruta] */

import { createHash } from 'node:crypto';
import { copyFileSync, existsSync, mkdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import updaterCore from '../desktop/electron/updater-core.cjs';

const { validateManifest } = updaterCore;
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

function fail(message) {
  console.error(`[manifest] ${message}`);
  process.exit(1);
}

function argument(name, fallback) {
  const index = process.argv.indexOf(`--${name}`);
  if (index === -1) return fallback;
  const value = process.argv[index + 1];
  if (!value || value.startsWith('--')) fail(`falta un valor para --${name}`);
  return value;
}

function readJson(file) {
  return JSON.parse(readFileSync(file, 'utf8'));
}

function sha256(file) {
  return createHash('sha256').update(readFileSync(file)).digest('hex');
}

const rootPackage = readJson(path.join(root, 'package.json'));
const version = argument('version', rootPackage.version);
for (const app of ['desktop', 'mobile']) {
  const appVersion = readJson(path.join(root, app, 'package.json')).version;
  if (appVersion !== version) fail(`${app}/package.json está en ${appVersion}, no en ${version}`);
}

const notesPath = path.resolve(process.cwd(), argument('notes', path.join(root, 'updates', `notas-${version}.txt`)));
if (!existsSync(notesPath)) fail(`no existe el archivo de notas: ${notesPath}`);
const notes = readFileSync(notesPath, 'utf8').trim();
if (notes.length > 4000) fail(`las notas ocupan ${notes.length} caracteres; el máximo es 4000`);

const releasedAt = argument('released-at', new Date().toISOString());
if (Number.isNaN(Date.parse(releasedAt))) fail(`releasedAt no es una fecha ISO válida: ${releasedAt}`);

const windows = path.resolve(
  process.cwd(),
  argument('windows', path.join(root, 'artifacts', 'pc', `Lumen-PDF-${version}-portable.exe`)),
);
const android = path.resolve(
  process.cwd(),
  argument('android', path.join(root, 'artifacts', 'mobile', `Lumen-PDF-${version}-debug.apk`)),
);

const copyTarget = argument('copy', null);
if (copyTarget !== null) {
  const sources = {
    windows: path.join(root, 'desktop', 'release', `Lumen-PDF-${version}-portable.exe`),
    android: path.join(root, 'mobile', 'android', 'app', 'build', 'outputs', 'apk', 'debug', 'app-debug.apk'),
  };
  const destinations = { windows, android };
  if (!Object.hasOwn(sources, copyTarget)) fail(`--copy debe ser windows o android, no: ${copyTarget}`);
  const source = sources[copyTarget];
  if (!existsSync(source)) fail(`no existe la salida recién empaquetada: ${source}`);
  mkdirSync(path.dirname(destinations[copyTarget]), { recursive: true });
  copyFileSync(source, destinations[copyTarget]);
  console.log(`[manifest] copiado ${source} → ${destinations[copyTarget]}`);
}

function platform(file, mode) {
  if (!existsSync(file)) fail(`no existe el artefacto: ${file}`);
  const stats = statSync(file);
  if (!stats.isFile() || stats.size <= 0) fail(`el artefacto no es un archivo válido: ${file}`);
  const asset = path.basename(file);
  return {
    mode,
    asset,
    url: `https://github.com/eddydktslorp/Lumen-PDF/releases/download/v${version}/${asset}`,
    size: stats.size,
    sha256: sha256(file),
  };
}

const manifest = {
  schema: 1,
  product: 'Lumen PDF',
  version,
  releasedAt,
  releaseUrl: `https://github.com/eddydktslorp/Lumen-PDF/releases/tag/v${version}`,
  notes,
  platforms: {
    'windows-x64': platform(windows, 'assisted'),
    android: platform(android, 'manual'),
  },
};

validateManifest(manifest);
const output = `${JSON.stringify(manifest, null, 2)}\n`;
const updatesDir = path.join(root, 'updates');
const artifactsDir = path.join(root, 'artifacts');
mkdirSync(updatesDir, { recursive: true });
mkdirSync(artifactsDir, { recursive: true });
writeFileSync(path.join(updatesDir, 'latest.json'), output);
writeFileSync(path.join(artifactsDir, 'latest.json'), output);
const sums = [
  `${sha256(windows)}  pc/${path.basename(windows)}`,
  `${sha256(android)}  mobile/${path.basename(android)}`,
  `${createHash('sha256').update(output).digest('hex')}  latest.json`,
].join('\n');
writeFileSync(path.join(artifactsDir, 'SHA256SUMS.txt'), `${sums}\n`);

console.log(`[manifest] versión ${version} → updates/latest.json, artifacts/latest.json y artifacts/SHA256SUMS.txt`);
for (const [name, entry] of Object.entries(manifest.platforms)) {
  console.log(`[manifest] ${name}: ${entry.asset} (${entry.size} bytes) ${entry.sha256}`);
}
