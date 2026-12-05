import { View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { messages } from '../../messages';
import { useToastStore } from '../../stores/toast.store';
import { Alert } from '../alert/alert';
import { Button } from '../button/button';

/** Mounted once in the root layout. Show a toast with useToastStore.getState().show(…). */
export function Toaster() {
  const toasts = useToastStore((state) => state.toasts);
  const dismiss = useToastStore((state) => state.dismiss);
  const insets = useSafeAreaInsets();
  if (toasts.length === 0) return null;
  return (
    <View pointerEvents="box-none" className="absolute inset-x-4 gap-2" style={{ bottom: insets.bottom + 16 }}>
      {toasts.map((toast) => (
        <Alert
          key={toast.id}
          tone={toast.tone}
          appearance="solid"
          actions={
            <Button size="xs" variant="ghost" onPress={() => dismiss(toast.id)}>
              {messages.close}
            </Button>
          }
        >
          {toast.message}
        </Alert>
      ))}
    </View>
  );
}
