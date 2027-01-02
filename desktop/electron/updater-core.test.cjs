'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const {
  parseVersion,
  compareVersions,
  isNewer,
  validateManifest,
  selectPlatform,
} = require('./updater-core.cjs');

const valid = {
  schema: 1,
  product: 'Lumen PDF',
  version: '1.0.0',
  releasedAt: '2027-01-01T18:00:00-05:00',
  releaseUrl: 'https://github.com/eddydktslorp/Lumen-PDF/releases/tag/v1.0.0',
  notes: 'Notas de la versión.',
  platforms: {
    'windows-x64': {
      mode: 'assisted',
      asset: 'Lumen-PDF-1.0.0-portable.exe',
      url: 'https://github.com/eddydktslorp/Lumen-PDF/releases/download/v1.0.0/Lumen-PDF-1.0.0-portable.exe',
      size: 1234,
      sha256: 'a'.repeat(64),
    },
    android: {
      mode: 'manual',
      asset: 'Lumen-PDF-1.0.0-debug.apk',
      url: 'https://github.com/eddydktslorp/Lumen-PDF/releases/download/v1.0.0/Lumen-PDF-1.0.0-debug.apk',
      size: 123,
      sha256: 'b'.repeat(64),
    },
  },
};

test('parsea y compara versiones estables', () => {
  assert.deepEqual(parseVersion('v1.2.3'), [1, 2, 3]);
  assert.equal(parseVersion('1.2'), null);
  assert.equal(compareVersions('1.0.0', '0.1.0'), 1);
  assert.equal(compareVersions('1.0.0', '1.0.0'), 0);
  assert.equal(compareVersions('1.0.0', '1.0.1'), -1);
  assert.equal(isNewer('v1.0.0', '0.1.0'), true);
  assert.equal(isNewer('1.0.0', '1.0.0'), false);
  assert.throws(() => compareVersions('1.0', '1.0.0'));
});

test('valida el manifiesto y normaliza la versión', () => {
  const manifest = validateManifest(valid);
  assert.equal(manifest.version, '1.0.0');
  assert.equal(selectPlatform(manifest, 'win32', 'x64').asset, 'Lumen-PDF-1.0.0-portable.exe');
  assert.equal(selectPlatform(manifest, 'darwin', 'x64'), null);
});

test('rechaza URL ajenas, hashes inválidos y assets con ruta', () => {
  const wrongHost = structuredClone(valid);
  wrongHost.platforms['windows-x64'].url = 'https://example.com/Lumen-PDF-1.0.0-portable.exe';
  assert.throws(() => validateManifest(wrongHost), /URL inválida/);

  const badHash = structuredClone(valid);
  badHash.platforms.android.sha256 = 'nope';
  assert.throws(() => validateManifest(badHash), /sha256 inválido/);

  const traversal = structuredClone(valid);
  traversal.platforms.android.asset = '../otro.exe';
  assert.throws(() => validateManifest(traversal), /asset inválido/);

  const missingAndroid = structuredClone(valid);
  delete missingAndroid.platforms.android;
  assert.throws(() => validateManifest(missingAndroid), /falta android/);
});
