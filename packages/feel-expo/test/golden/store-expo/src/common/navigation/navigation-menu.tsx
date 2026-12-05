import { router, usePathname } from 'expo-router';
import { SymbolView } from 'expo-symbols';
import { Pressable, ScrollView, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useThemeColor } from '../../theme/use-theme-color';
import { cn } from '../lib/cn';
import { isActive, useNavigationEntries } from './navigation.gen';

/**
 * The app navigation inside the drawer (mobile.navigation: drawer). Yours: make it faithful to the design; keep
 * the entries from useNavigationEntries() (they already hide what the user may not open) and call onNavigate.
 */
export function NavigationMenu({ onNavigate }: { onNavigate: () => void }) {
  const entries = useNavigationEntries();
  const pathname = usePathname();
  const insets = useSafeAreaInsets();
  const activeTint = useThemeColor('primary-content');
  const tint = useThemeColor('base-content');
  return (
    <ScrollView className="flex-1 bg-base-100" contentContainerStyle={{ paddingTop: insets.top + 12, paddingBottom: insets.bottom + 12 }}>
      <View accessibilityRole="menu" className="gap-1 px-3">
        {entries.map((entry) => {
          const active = isActive(pathname, entry);
          return (
            <Pressable
              key={entry.module}
              accessibilityRole="menuitem"
              accessibilityLabel={entry.label}
              accessibilityState={{ selected: active }}
              className={cn('flex-row items-center gap-3 rounded-field px-3 py-3', active && 'bg-primary')}
              onPress={() => {
                router.navigate(entry.href);
                onNavigate();
              }}>
              {({ pressed }) => (
                <>
                  <SymbolView name={entry.icon} size={22} tintColor={active ? activeTint : tint} />
                  <Text className={cn('text-base', active ? 'font-semibold text-primary-content' : 'text-base-content', pressed && 'opacity-70')}>
                    {entry.label}
                  </Text>
                </>
              )}
            </Pressable>
          );
        })}
      </View>
    </ScrollView>
  );
}
