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
    <div className="pointer-events-none fixed bottom-10 left-1/2 z-toast flex -translate-x-1/2 flex-col items-center gap-2">
      {toasts.map((t) => (
        <button
          key={t.id}
          type="button"
          onClick={() => dismiss(t.id)}
          className="surface-card pointer-events-auto flex animate-pop-in items-center gap-2 px-3 py-2 text-sm"
        >
          <span className={KIND[t.kind].cls}>
            <Icon name={KIND[t.kind].icon} size={16} />
          </span>
          {t.msg}
        </button>
      ))}
    </div>
  );
}
