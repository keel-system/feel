import { useToastStore } from '../../stores/toast.store';
import { messages } from '../../messages';
import { Alert } from '../alert/alert';

/** Mounted once in the providers. Show a toast with useToastStore.getState().show(…). */
export function Toaster() {
  const toasts = useToastStore((state) => state.toasts);
  const dismiss = useToastStore((state) => state.dismiss);
  if (toasts.length === 0) return null;
  return (
    <div className="toast toast-end toast-bottom z-50">
      {toasts.map((toast) => (
        <Alert
          key={toast.id}
          tone={toast.tone}
          appearance="solid"
          actions={
            <button type="button" className="btn btn-ghost btn-xs" onClick={() => dismiss(toast.id)}>
              {messages.close}
            </button>
          }
        >
          {toast.message}
        </Alert>
      ))}
    </div>
  );
}
