import type { ReactNode } from 'react';

/** En pantalla táctil no hay "pasar el cursor": se conserva la API pero sin globo. */
interface TooltipProps {
  label: string;
  shortcut?: string;
  side?: 'bottom' | 'right' | 'top';
  children: ReactNode;
}
export function Tooltip({ children }: TooltipProps) {
  return <>{children}</>;
}
