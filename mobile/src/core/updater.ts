import pkg from '../../package.json';
import { isNative, LumenNative } from './native';

export const CURRENT_VERSION = String(pkg.version);
export const MOBILE_MANIFEST_URL =
  'https://raw.githubusercontent.com/eddydktslorp/Lumen-PDF/main/updates/latest.json';

const RELEASE_PAGE = 'https://github.com/eddydktslorp/Lumen-PDF/releases/tag/';
const RELEASE_ASSET = 'https://github.com/eddydktslorp/Lumen-PDF/releases/download/';

export interface MobileUpdate {
  version: string;
  notes: string;
  releaseUrl: string;
  asset: string;
  size: number;
  sha256: string;
  url: string;
}

export type UpdateCheckResult =
  | { status: 'up-to-date'; currentVersion: string; latestVersion: string }
  | { status: 'available'; currentVersion: string; update: MobileUpdate }
  | { status: 'error'; currentVersion: string; error: string };

function semver(value: unknown): string | null {
  if (typeof value !== 'string') return null;
  const match = /^v?(\d+)\.(\d+)\.(\d+)(?:-([0-9A-Za-z.-]+))?(?:\+[0-9A-Za-z.-]+)?$/.exec(value.trim());
  if (!match) return null;
  return `${Number(match[1])}.${Number(match[2])}.${Number(match[3])}${match[4] ? `-${match[4]}` : ''}`;
}

/** Comparación sencilla de versiones estables; devuelve 1 si a > b. */
export function compareVersions(a: string, b: string): number {
  const parts = (value: string) => {
    const [main] = value.split('-');
    return main.split('.').map((part) => Number(part));
  };
  const av = parts(a);
  const bv = parts(b);
  for (let i = 0; i < 3; i++) {
    if ((av[i] ?? 0) !== (bv[i] ?? 0)) return (av[i] ?? 0) > (bv[i] ?? 0) ? 1 : -1;
  }
  if (a.includes('-') !== b.includes('-')) return a.includes('-') ? -1 : 1;
  return 0;
}

function validateAndroid(raw: unknown, version: string): MobileUpdate {
  if (!raw || typeof raw !== 'object') throw new Error('El manifiesto de actualización no es válido.');
  const data = raw as Record<string, unknown>;
  const asset = data.asset;
  const url = data.url;
  const size = data.size;
  const sha256 = data.sha256;

  if (
    data.mode !== 'manual' ||
    typeof asset !== 'string' ||
    !asset.toLowerCase().endsWith('.apk') ||
    asset.includes('/') ||
    asset.includes('\\') ||
    url !== `${RELEASE_ASSET}v${version}/${asset}` ||
    typeof size !== 'number' ||
    !Number.isSafeInteger(size) ||
    size <= 0 ||
    typeof sha256 !== 'string' ||
    !/^[a-f0-9]{64}$/.test(sha256)
  ) {
    throw new Error('La entrada Android del manifiesto de actualización no es válida.');
  }

  return {
    version,
    notes: '',
    releaseUrl: `${RELEASE_PAGE}v${version}`,
    asset,
    size,
    sha256,
    url,
  };
}

function validateManifest(raw: unknown): { version: string; notes: string; android: MobileUpdate } {
  if (!raw || typeof raw !== 'object') throw new Error('El manifiesto de actualización no es válido.');
  const data = raw as Record<string, unknown>;
  const version = semver(data.version);
  if (data.schema !== 1 || data.product !== 'Lumen PDF' || !version) {
    throw new Error('El manifiesto de actualización no es válido.');
  }
  if (data.releaseUrl !== `${RELEASE_PAGE}v${version}`) {
    throw new Error('El enlace de la release no es válido.');
  }
  if (typeof data.releasedAt !== 'string' || Number.isNaN(Date.parse(data.releasedAt))) {
    throw new Error('La fecha de la actualización no es válida.');
  }
  const notes = typeof data.notes === 'string' ? data.notes.slice(0, 4000) : '';
  const platforms = data.platforms as Record<string, unknown> | undefined;
  if (!platforms || !platforms.android) throw new Error('La actualización no incluye Android.');
  return { version, notes, android: { ...validateAndroid(platforms.android, version), notes } };
}

/** Comprobación manual desde la hoja de ajustes. Nunca descarga ni instala sola. */
export async function checkMobileUpdate(): Promise<UpdateCheckResult> {
  try {
    const separator = MOBILE_MANIFEST_URL.includes('?') ? '&' : '?';
    const response = await fetch(`${MOBILE_MANIFEST_URL}${separator}t=${Date.now()}`, {
      cache: 'no-store',
      headers: { Accept: 'application/json' },
    });
    if (!response.ok) throw new Error(`GitHub no respondió (${response.status}). Inténtalo de nuevo más tarde.`);
    const manifest = validateManifest(await response.json());
    if (compareVersions(manifest.version, CURRENT_VERSION) <= 0) {
      return { status: 'up-to-date', currentVersion: CURRENT_VERSION, latestVersion: manifest.version };
    }
    return { status: 'available', currentVersion: CURRENT_VERSION, update: manifest.android };
  } catch (error) {
    const message =
      error instanceof Error && error.message && !/Failed to fetch|NetworkError|Load failed/i.test(error.message)
        ? error.message
        : 'No se pudo comprobar la actualización. Revisa tu conexión e inténtalo de nuevo.';
    return { status: 'error', currentVersion: CURRENT_VERSION, error: message };
  }
}

/** Abre solo enlaces https; en Android usa el navegador del sistema. */
export async function openExternalUrl(url: string): Promise<void> {
  const parsed = new URL(url);
  if (parsed.protocol !== 'https:') throw new Error('Solo se permiten enlaces https.');
  if (isNative()) {
    await LumenNative.openExternal({ url: parsed.toString() });
  } else {
    window.open(parsed.toString(), '_blank', 'noopener,noreferrer');
  }
}
