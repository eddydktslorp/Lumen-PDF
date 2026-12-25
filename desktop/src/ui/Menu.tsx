import { useEffect, useRef, useState, type ReactNode, type RefObject } from 'react';
import { Icon, type IconName } from '@/design/icons';
import { formatShortcut } from '@/core/shortcuts';

export interface MenuEntry {
  label?: string;
  shortcut?: string;
  icon?: IconName;
  checked?: boolean;
  disabled?: boolean;
  separator?: boolean;
  onSelect?: () => void;
}

/** Cierra al hacer clic fuera o pulsar Escape */
export function useDismiss(ref: RefObject<HTMLElement>, onClose: () => void, active: boolean) {
  useEffect(() => {
    if (!active) return;
    const down = (e: MouseEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) onClose();
    };
    const key = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    document.addEventListener('mousedown', down);
    document.addEventListener('keydown', key);
    return () => {
      document.removeEventListener('mousedown', down);
      document.removeEventListener('keydown', key);
    };
  }, [ref, onClose, active]);
}

export function MenuList({ items, onClose, className = '' }: { items: MenuEntry[]; onClose: () => void; className?: string }) {
  return (
    <div role="menu" className={`menu ${className}`}>
      {items.map((it, i) =>
        it.separator ? (
          <div key={i} className="menu-sep" />
        ) : (
          <button
            key={i}
            role="menuitem"
            type="button"
            disabled={it.disabled}
            className="menu-item"
            onClick={() => {
              onClose();
              it.onSelect?.();
            }}
          >
            <span className="grid w-4 place-items-center text-fg-muted">
              {it.checked ? <Icon name="check" size={14} /> : it.icon ? <Icon name={it.icon} size={15} /> : null}
            </span>
            <span className="flex-1 truncate">{it.label}</span>
            {it.shortcut && <span className="font-mono text-[11px] text-fg-faint">{formatShortcut(it.shortcut)}</span>}
          </button>
        ),
      )}
    </div>
  );
}

interface PopMenuProps {
  trigger: ReactNode;
  items: MenuEntry[];
  align?: 'left' | 'right';
  triggerClassName?: string;
  label?: string;
}

/** Botón + menú desplegable */
export function PopMenu({ trigger, items, align = 'left', triggerClassName = 'btn btn-ghost btn-sm', label }: PopMenuProps) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  useDismiss(ref, () => setOpen(false), open);
  return (
    <div ref={ref} className="relative inline-block">
      <button type="button" aria-label={label} aria-haspopup="menu" aria-expanded={open} className={triggerClassName} onClick={() => setOpen((o) => !o)}>
        {trigger}
      </button>
      {open && <MenuList items={items} onClose={() => setOpen(false)} className={`absolute top-full mt-1 ${align === 'right' ? 'right-0' : 'left-0'}`} />}
    </div>
  );
}
