import { useEffect, useRef, useState, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { IconButton } from './Button';

interface SheetProps {
  title: string;
  onClose: () => void;
  children: ReactNode;
  footer?: ReactNode;
  actions?: ReactNode;
  /** auto = al contenido · half = mitad de pantalla (deja ver el documento) · tall = casi toda */
  size?: 'auto' | 'half' | 'tall';
  /** false = sin oscurecer y sin bloquear el documento (p. ej. Buscar) */
  dim?: boolean;
}

/** Hoja inferior: se arrastra hacia abajo para cerrarla. El botón Atrás del sistema la cierra (core/launch.ts). */
export function Sheet({ title, onClose, children, footer, actions, size = 'auto', dim = true }: SheetProps) {
  const [dy, setDy] = useState(0);
  const start = useRef<{ y: number; t: number } | null>(null);
  const pointer = useRef<number | null>(null);
  const surface = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const active = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    const root = document.getElementById('root');
    const previousOverflow = root?.style.overflow ?? '';
    if (root) root.style.overflow = 'hidden';
    surface.current?.focus({ preventScroll: true });

    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.preventDefault();
        onClose();
        return;
      }
      if (event.key !== 'Tab' || !surface.current) return;
      const focusables = Array.from(
        surface.current.querySelectorAll<HTMLElement>(
          'a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])',
        ),
      ).filter((node) => node.offsetParent !== null || node === document.activeElement);
      if (focusables.length === 0) {
        event.preventDefault();
        surface.current.focus();
        return;
      }
      const first = focusables[0];
      const last = focusables[focusables.length - 1];
      if (event.shiftKey && (document.activeElement === first || document.activeElement === surface.current)) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault();
        first.focus();
      }
    };
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('keydown', onKey);
      if (root) root.style.overflow = previousOverflow;
      active?.focus({ preventScroll: true });
    };
  }, [onClose]);

  const down = (e: React.PointerEvent) => {
    if (!e.isPrimary) return;
    pointer.current = e.pointerId;
    start.current = { y: e.clientY, t: Date.now() };
    e.currentTarget.setPointerCapture(e.pointerId);
  };
  const move = (e: React.PointerEvent) => {
    if (start.current && e.pointerId === pointer.current) setDy(Math.max(0, e.clientY - start.current.y));
  };
  const up = (e: React.PointerEvent) => {
    if (e.pointerId !== pointer.current) return;
    pointer.current = null;
    const s = start.current;
    start.current = null;
    if (s && (dy > 110 || (dy > 40 && dy / Math.max(1, Date.now() - s.t) > 0.6))) onClose();
    else setDy(0);
  };

  const h = size === 'tall' ? 'h-[86%]' : size === 'half' ? 'h-[46%]' : 'max-h-[86%]';
  return createPortal(
    <div className={`fixed inset-0 z-modal flex items-end ${dim ? 'animate-fade-in bg-black/50' : 'pointer-events-none'}`} onPointerDown={(e) => dim && e.target === e.currentTarget && onClose()}>
      <div
        ref={surface}
        role="dialog"
        tabIndex={-1}
        aria-modal={dim}
        aria-label={title}
        className={`pointer-events-auto flex w-full animate-sheet-up flex-col rounded-t-xl border-t border-line bg-surface shadow-3 outline-none ${h}`}
        style={{ transform: dy ? `translateY(${dy}px)` : undefined, transition: start.current ? 'none' : 'transform var(--dur) var(--ease-out)', paddingBottom: 'var(--sab)' }}
      >
        <div className="shrink-0 touch-none select-none" onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={up}>
          <div className="flex justify-center pt-2"><span className="sheet-handle" /></div>
          <header className="flex h-12 items-center justify-between pl-5 pr-2">
            <h2 className="text-md font-semibold">{title}</h2>
            <div className="flex items-center" onPointerDown={(e) => e.stopPropagation()}>
              {actions}
              <IconButton icon="close" label="Cerrar" onClick={onClose} />
            </div>
          </header>
        </div>
        <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-4 pb-4 pt-1">{children}</div>
        {footer && <footer className="flex shrink-0 justify-end gap-2 border-t border-line p-3">{footer}</footer>}
      </div>
    </div>,
    document.body,
  );
}
