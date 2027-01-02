import { useCallback, useEffect, useState } from 'react';
import type { UpdaterState } from '@/core/fileio';

const idleState = (): UpdaterState => ({
  status: 'idle',
  currentVersion: '',
  latestVersion: null,
  notes: '',
  releaseUrl: '',
  assetName: '',
  size: 0,
  progress: null,
  downloadedPath: null,
  checkedAt: null,
  error: null,
});

function errorMessage(error: unknown): string {
  return error instanceof Error ? error.message : 'No se pudo completar la comprobación.';
}

/** Estado del actualizador de escritorio (vía IPC seguro del preload). */
export function useUpdater() {
  const api = typeof window !== 'undefined' ? window.lumen?.updater : undefined;
  const [state, setState] = useState<UpdaterState>(idleState);

  useEffect(() => {
    if (!api) return;
    let active = true;
    const off = api.onStatus((next) => {
      if (active) setState(next);
    });
    api.status().then((next) => {
      if (active) setState(next);
    }).catch(() => undefined);
    return () => {
      active = false;
      off();
    };
  }, [api]);

  const run = useCallback(async (action: 'check' | 'download') => {
    if (!api) return null;
    try {
      const next = await api[action]();
      setState(next);
      return next;
    } catch (error) {
      setState((previous) => ({ ...previous, status: 'error', error: errorMessage(error) }));
      return null;
    }
  }, [api]);

  const check = useCallback(() => run('check'), [run]);
  const download = useCallback(() => run('download'), [run]);
  const install = useCallback(async () => {
    if (!api) return { ok: false, error: 'La instalación de actualizaciones solo está disponible en la app de escritorio.' };
    try {
      const result = await api.install();
      if (!result.ok) {
        setState((previous) => ({ ...previous, status: 'downloaded', error: result.error ?? 'No se pudo preparar la instalación.' }));
      }
      return result;
    } catch (error) {
      const message = errorMessage(error);
      setState((previous) => ({ ...previous, status: 'downloaded', error: message }));
      return { ok: false, error: message };
    }
  }, [api]);

  return { state, available: !!api, check, download, install };
}
