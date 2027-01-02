import type { ReactNode } from 'react';
import { Icon } from '@/design/icons';

export function Divider({ vertical = false, className = '' }: { vertical?: boolean; className?: string }) {
  return vertical ? <span className={`mx-1 h-5 w-px shrink-0 bg-line ${className}`} /> : <hr className={`border-0 border-t border-line ${className}`} />;
}

export function Kbd({ children }: { children: ReactNode }) {
  return <span className="kbd">{children}</span>;
}

export function Spinner({ size = 18 }: { size?: number }) {
  return (
    <span className="inline-block animate-spin text-accent">
      <Icon name="spinner" size={size} />
    </span>
  );
}

interface SliderProps {
  label: string;
  value: number;
  min: number;
  max: number;
  step?: number;
  onChange: (v: number) => void;
  format?: (v: number) => string;
}

export function Slider({ label, value, min, max, step = 1, onChange, format }: SliderProps) {
  return (
    <label className="block">
      <span className="mb-1 flex items-center justify-between text-xs text-fg-muted">
        {label}
        <span className="font-mono text-fg">{format ? format(value) : value}</span>
      </span>
      <input type="range" className="w-full accent-accent" min={min} max={max} step={step} value={value} onChange={(e) => onChange(Number(e.target.value))} />
    </label>
  );
}

export function Switch({ checked, onChange, label }: { checked: boolean; onChange: (v: boolean) => void; label: string }) {
  return (
    <button type="button" role="switch" aria-checked={checked} onClick={() => onChange(!checked)} className="flex w-full items-center justify-between rounded-md py-1 text-sm text-fg-muted hover:text-fg">
      {label}
      <span className={`relative h-5 w-9 rounded-full transition-colors duration-fast ${checked ? 'bg-accent' : 'bg-surface-3'}`}>
        <span className={`absolute top-0.5 h-4 w-4 rounded-full bg-white shadow-1 transition-all duration-fast ${checked ? 'left-[18px]' : 'left-0.5'}`} />
      </span>
    </button>
  );
}

export function Segmented<T extends string>({ options, value, onChange }: { options: { id: T; label: string }[]; value: T; onChange: (v: T) => void }) {
  return (
    <div role="tablist" className="flex rounded-md bg-surface-2 p-0.5">
      {options.map((o) => (
        <button
          key={o.id}
          role="tab"
          aria-selected={value === o.id}
          type="button"
          onClick={() => onChange(o.id)}
          className={`h-10 flex-1 rounded-[5px] text-xs font-medium transition-colors duration-fast ${value === o.id ? 'bg-surface-3 text-fg shadow-1' : 'text-fg-muted hover:text-fg'}`}
        >
          {o.label}
        </button>
      ))}
    </div>
  );
}

export function Field({ label, children }: { label: string; children: ReactNode }) {
  return (
    <label className="block">
      <span className="mb-1 block text-xs text-fg-muted">{label}</span>
      {children}
    </label>
  );
}

export function EmptyHint({ icon, title, children }: { icon: Parameters<typeof Icon>[0]['name']; title: string; children?: ReactNode }) {
  return (
    <div className="flex flex-col items-center gap-2 px-6 py-10 text-center">
      <span className="grid h-10 w-10 place-items-center rounded-full bg-surface-3 text-fg-faint">
        <Icon name={icon} size={20} />
      </span>
      <p className="text-sm font-medium text-fg">{title}</p>
      {children && <p className="text-xs text-fg-muted">{children}</p>}
    </div>
  );
}
