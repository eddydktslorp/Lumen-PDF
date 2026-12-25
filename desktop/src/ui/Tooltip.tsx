import { useEffect, useRef, useState, type ReactNode } from 'react';
import { formatShortcut } from '@/core/shortcuts';

type Side = 'bottom' | 'right' | 'top';

interface TooltipProps {
  label: string;
  shortcut?: string;
  side?: Side;
  children: ReactNode;
}

/**
 * Tooltip con posición FIJA (position: fixed). Así nunca amplía el área desplazable
 * de su contenedor (antes provocaba una barra de scroll vertical en la barra de herramientas)
 * y no queda recortado por contenedores con overflow.
 */
export function Tooltip({ label, shortcut, side = 'bottom', children }: TooltipProps) {
  const [pos, setPos] = useState<{ x: number; y: number } | null>(null);
  const timer = useRef<number>();

  useEffect(() => () => window.clearTimeout(timer.current), []);

  const show = (e: React.MouseEvent<HTMLElement>) => {
    const r = e.currentTarget.getBoundingClientRect();
    window.clearTimeout(timer.current);
    timer.current = window.setTimeout(() => {
      if (side === 'right') setPos({ x: r.right + 8, y: r.top + r.height / 2 });
      else {
        const x = Math.min(window.innerWidth - 90, Math.max(90, r.left + r.width / 2));
        setPos({ x, y: side === 'top' ? r.top - 8 : r.bottom + 8 });
      }
    }, 450);
  };
  const hide = () => {
    window.clearTimeout(timer.current);
    setPos(null);
  };

  const transform = side === 'right' ? 'translateY(-50%)' : side === 'top' ? 'translate(-50%, -100%)' : 'translateX(-50%)';

  return (
    <span className="inline-flex" onMouseEnter={show} onMouseLeave={hide} onMouseDown={hide}>
      {children}
      {pos && (
        <span
          role="tooltip"
          className="pointer-events-none fixed flex animate-fade-in items-center gap-2 whitespace-nowrap rounded-md border border-line bg-surface-3 px-2 py-1 text-xs text-fg shadow-2"
          style={{ left: pos.x, top: pos.y, transform, zIndex: 1000 }}
        >
          {label}
          {shortcut && <span className="kbd">{formatShortcut(shortcut)}</span>}
        </span>
      )}
    </span>
  );
}
