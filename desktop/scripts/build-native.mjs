import { spawnSync } from 'node:child_process';
import { copyFileSync, existsSync, mkdirSync } from 'node:fs';
import { homedir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const desktopRoot = path.resolve(here, '..');
const crateDir = path.join(desktopRoot, 'native', 'lumen-core');
const binDir = path.join(desktopRoot, 'native', 'bin');

function findCargo() {
  if (process.env.CARGO) return process.env.CARGO;
  const candidates = [
    path.join(homedir(), '.cargo', 'bin', process.platform === 'win32' ? 'cargo.exe' : 'cargo'),
    'cargo',
  ];
  for (const candidate of candidates) {
    if (candidate === 'cargo' || existsSync(candidate)) return candidate;
  }
  return 'cargo';
}

const command = findCargo();
console.log(`[native] cargo: ${command}`);
const testOnly = process.argv.includes('--test');
const result = spawnSync(
  command,
  testOnly
    ? ['test', '--manifest-path', path.join(crateDir, 'Cargo.toml')]
    : ['build', '--release', '--manifest-path', path.join(crateDir, 'Cargo.toml')],
  { stdio: 'inherit', env: process.env },
);
if (result.error) {
  console.error('[native] No se pudo ejecutar cargo. Instala Rust (https://rustup.rs) o define CARGO.');
  console.error(result.error.message);
  process.exit(1);
}
if (result.status !== 0) process.exit(result.status ?? 1);
if (testOnly) process.exit(0);

const source =
  process.platform === 'win32'
    ? path.join(crateDir, 'target', 'release', 'lumen-core.exe')
    : path.join(crateDir, 'target', 'release', 'lumen-core');
if (!existsSync(source)) {
  console.error(`[native] cargo terminó sin crear ${source}`);
  process.exit(1);
}
mkdirSync(binDir, { recursive: true });
const destination = path.join(binDir, path.basename(source));
copyFileSync(source, destination);
console.log(`[native] verificado ${destination}`);
