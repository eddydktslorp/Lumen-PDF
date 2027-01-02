/* Helpers sin dependencias de Electron para el actualizador de Lumen PDF.
   Se prueban con `node --test electron/updater-core.test.cjs`. */

'use strict';

const OWNER_REPO = 'eddydktslorp/Lumen-PDF';
const HEX_64 = /^[0-9a-f]{64}$/;

function parseVersion(value) {
  const match = /^v?(\d+)\.(\d+)\.(\d+)$/.exec(String(value ?? '').trim());
  if (!match) return null;
  const parts = match.slice(1).map(Number);
  if (!parts.every((part) => Number.isSafeInteger(part) && part >= 0)) return null;
  return parts;
}

/** Devuelve 1 si `a` es mayor, -1 si es menor, 0 si son iguales. */
function compareVersions(a, b) {
  const left = parseVersion(a);
  const right = parseVersion(b);
  if (!left || !right) throw new Error('Versión no válida');
  for (let i = 0; i < 3; i += 1) {
    if (left[i] !== right[i]) return left[i] > right[i] ? 1 : -1;
  }
  return 0;
}

function isNewer(candidate, current) {
  return compareVersions(candidate, current) > 0;
}

function isHttpsUrl(value) {
  try {
    const url = new URL(value);
    return url.protocol === 'https:' && !url.username && !url.password;
  } catch {
    return false;
  }
}

function checkPlatformEntry(name, entry, expectedMode, version) {
  if (!entry || typeof entry !== 'object' || Array.isArray(entry)) {
    throw new Error(`manifest: falta ${name}`);
  }
  if (entry.mode !== expectedMode) throw new Error(`manifest: modo inválido en ${name}`);
  if (typeof entry.asset !== 'string' || !entry.asset || /[\\/]/.test(entry.asset)) {
    throw new Error(`manifest: asset inválido en ${name}`);
  }
  if (!Number.isSafeInteger(entry.size) || entry.size <= 0) {
    throw new Error(`manifest: tamaño inválido en ${name}`);
  }
  if (typeof entry.sha256 !== 'string' || !HEX_64.test(entry.sha256)) {
    throw new Error(`manifest: sha256 inválido en ${name}`);
  }
  const expectedUrl = `https://github.com/${OWNER_REPO}/releases/download/v${version}/${entry.asset}`;
  if (entry.url !== expectedUrl) throw new Error(`manifest: URL inválida en ${name}`);
  return {
    mode: entry.mode,
    asset: entry.asset,
    url: entry.url,
    size: entry.size,
    sha256: entry.sha256,
  };
}

/**
 * Valida y normaliza el manifiesto que publica cada Release.
 * Solo se aceptan assets del propio repositorio y URLs https de GitHub.
 */
function validateManifest(raw) {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    throw new Error('manifest: formato inválido');
  }
  if (raw.schema !== 1) throw new Error('manifest: schema no soportado');
  if (raw.product !== 'Lumen PDF') throw new Error('manifest: producto inesperado');
  const version = String(raw.version ?? '').replace(/^v/, '');
  if (!parseVersion(version)) throw new Error('manifest: versión inválida');
  const tag = `v${version}`;
  const expectedReleaseUrl = `https://github.com/${OWNER_REPO}/releases/tag/${tag}`;
  if (raw.releaseUrl !== expectedReleaseUrl) throw new Error('manifest: releaseUrl inválida');
  if (typeof raw.releasedAt !== 'string' || Number.isNaN(Date.parse(raw.releasedAt))) {
    throw new Error('manifest: releasedAt inválido');
  }
  if (typeof raw.notes !== 'string' || raw.notes.length > 4000) {
    throw new Error('manifest: notas inválidas');
  }
  const platforms = raw.platforms;
  if (!platforms || typeof platforms !== 'object' || Array.isArray(platforms)) {
    throw new Error('manifest: faltan plataformas');
  }
  return {
    schema: 1,
    product: 'Lumen PDF',
    version,
    releasedAt: raw.releasedAt,
    releaseUrl: raw.releaseUrl,
    notes: raw.notes,
    platforms: {
      'windows-x64': checkPlatformEntry('windows-x64', platforms['windows-x64'], 'assisted', version),
      android: checkPlatformEntry('android', platforms.android, 'manual', version),
    },
  };
}

function selectPlatform(manifest, platform = process.platform, arch = process.arch) {
  if (platform === 'win32' && arch === 'x64') return manifest.platforms['windows-x64'];
  return null;
}

module.exports = {
  OWNER_REPO,
  parseVersion,
  compareVersions,
  isNewer,
  validateManifest,
  selectPlatform,
  isHttpsUrl,
};
