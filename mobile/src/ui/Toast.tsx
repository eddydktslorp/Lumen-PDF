import { Icon, type IconName } from '@/design/icons';
import { useUi } from '@/store/uiStore';

const KIND: Record<'info' | 'success' | 'error', { icon: IconName; cls: string }> = {
  info: { icon: 'info', cls: 'text-accent' },
  success: { icon: 'check', cls: 'text-success' },
  error: { icon: 'close', cls: 'text-danger' },
};

export function ToastHost() {
  const toasts = useUi((s) => s.toasts);
  const dismiss = useUi((s) => s.dismissToast);
  return (
    <div className="pointer-events-none absolute inset-x-4 z-toast flex flex-col items-center gap-2" style={{ bottom: 'calc(var(--bottomnav-h) + var(--sab) + 16px)' }}>
      {toasts.map((t) => (
        <button key={t.id} type="button" onClick={() => dismiss(t.id)} className="surface-card pointer-events-auto flex max-w-full animate-toast-in items-center gap-2 bg-surface-2 px-4 py-3 text-sm">
          <span className={KIND[t.kind].cls}><Icon name={KIND[t.kind].icon} size={16} /></span>
          <span className="text-left">{t.msg}</span>
        </button>
      ))}
    </div>
  );
}
