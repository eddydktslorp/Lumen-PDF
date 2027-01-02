import { createContext, useContext, useLayoutEffect, type ReactNode } from 'react';

/**
 * Lumen Studio: identidad visual compartida por escritorio y Android.
 * Los valores viven en styles/studio.css y se aplican a la interfaz real
 * mediante data-studio="lumen"; este proveedor solo publica los metadatos.
 */
export const STUDIO_META = {
  id: 'lumen',
  name: 'Lumen Studio',
  version: '1.0',
  description: 'Sistema de diseño de Lumen PDF: violeta Lumen, papel cálido, oro y ocre sobre superficies limpias.',
  palette: [
    { name: 'Violeta Lumen', token: '--studio-primary', value: 'rgb(109 109 240)' },
    { name: 'Papel', token: '--studio-paper', value: 'rgb(248 245 239)' },
    { name: 'Oro', token: '--studio-gold', value: 'rgb(215 164 74)' },
    { name: 'Ocre', token: '--studio-ochre', value: 'rgb(170 107 63)' },
    { name: 'Tinta', token: '--studio-ink', value: 'rgb(29 27 38)' },
  ],
  radii: ['8px', '12px', '18px', '26px'],
} as const;

type StudioValue = typeof STUDIO_META;
const StudioContext = createContext<StudioValue>(STUDIO_META);

export function StudioProvider({ children }: { children: ReactNode }) {
  useLayoutEffect(() => {
    const root = document.documentElement;
    const previous = root.dataset.studio;
    root.dataset.studio = 'lumen';
    return () => {
      if (previous === undefined) delete root.dataset.studio;
      else root.dataset.studio = previous;
    };
  }, []);

  return <StudioContext.Provider value={STUDIO_META}>{children}</StudioContext.Provider>;
}

export function useStudio() {
  return useContext(StudioContext);
}
