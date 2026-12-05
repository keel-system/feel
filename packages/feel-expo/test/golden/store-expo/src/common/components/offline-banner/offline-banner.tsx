import { Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useOnline } from '../../hooks/use-online';
import { OFFLINE_TEXT } from '../../lib/errors.gen';

/** The notice while there is no connection (errors.offline: banner), over the top of every screen. */
export function OfflineBanner() {
  const online = useOnline();
  const { top } = useSafeAreaInsets();
  if (online) return null;
  return (
    <View role="alert" className="bg-warning px-4 pb-2" style={{ paddingTop: top + 8 }}>
      <Text className="text-center text-sm font-semibold text-warning-content">{OFFLINE_TEXT}</Text>
    </View>
  );
}
