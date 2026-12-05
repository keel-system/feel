// La navegación de la app en el móvil (D11): las entradas de los módulos (generadas, con su icono y su acceso), el
// menú del drawer (del agente: se siembra una vez) y el botón que lo abre desde la cabecera. Solo se emite lo que
// usa algún layout: pestañas piden las entradas; un drawer, además, el menú y el botón.

import { HEADER, generated, hrefPattern, seed, str } from './render.js';
import { symbolName } from '../lib/icons.js';

export const NAVIGATION_FILE = 'src/common/navigation/navigation.gen.ts';
export const NAVIGATION_MENU_FILE = 'src/common/navigation/navigation-menu.tsx';
export const DRAWER_BUTTON_FILE = 'src/common/navigation/drawer-button.tsx';

/** Las navegaciones de los layouts que usa alguna página. */
const kinds = (model) => {
  const used = new Set(model.pages.map((p) => p.layout && `${p.layout.scope}:${p.layout.name}`));
  return new Set(model.layouts.filter((l) => used.has(`${l.scope}:${l.name}`)).map((l) => l.mobile?.kind));
};

function navigationFile(model) {
  const entries = model.navigation.map((n) => {
    const icon = symbolName(n.icon);
    const note = icon.known ? '' : ` // TODO(feel): no SF Symbol for "${n.icon}" on iOS: pick one`;
    return `  ${/^[a-z][a-z0-9]*$/.test(n.module) ? n.module : str(n.module)}: {
    module: ${str(n.module)},
    label: ${str(n.label)},
    path: ${str(n.path)},
    href: ${str(hrefPattern(n.path))} as Href,
    icon: { ios: ${str(icon.ios)}, android: ${str(icon.android)}, web: ${str(icon.web)} } as SymbolViewProps['name'],${note}
    authenticated: ${n.access === 'authenticated'},
    roles: [${n.roles.map(str).join(', ')}],
    permissions: [${n.permissions.map(str).join(', ')}],
  },`;
  });
  return generated(
    NAVIGATION_FILE,
    `${HEADER(model.name)}import type { Href } from 'expo-router';
import type { SymbolViewProps } from 'expo-symbols';
import { canAccess, useSessionStore, type SessionUser } from '../stores/session.store';

/** An entry of the app navigation (navigation of each module): a tab or an item of the drawer. */
export interface NavigationEntry {
  module: string;
  label: string;
  /** The address it opens (the page of its navigation.page). */
  path: string;
  href: Href;
  /** Material Symbols on Android and the web, SF Symbols on iOS. */
  icon: SymbolViewProps['name'];
  authenticated: boolean;
  roles: readonly string[];
  permissions: readonly string[];
}

/** The entries of the design, by module. */
export const ENTRIES = {
${entries.join('\n')}
} satisfies Record<string, NavigationEntry>;

/** The entries in the order of the design (navigation.order). */
export const NAVIGATION: readonly NavigationEntry[] = Object.values(ENTRIES);

/** Whether the user may open an entry: signed in if it asks for it, with its roles and permissions. */
export const isVisible = (user: SessionUser | null, entry: NavigationEntry): boolean =>
  (!entry.authenticated || user !== null) && canAccess(user, entry);

/** The entries this user may open; it changes when the session does. */
export function useNavigationEntries(): readonly NavigationEntry[] {
  const user = useSessionStore((state) => state.user);
  return NAVIGATION.filter((entry) => isVisible(user, entry));
}

/** Whether an address is the entry's or one under it (the active entry). */
export const isActive = (pathname: string, entry: NavigationEntry): boolean =>
  entry.path === '/' ? pathname === '/' : pathname === entry.path || pathname.startsWith(\`\${entry.path}/\`);
`
  );
}

function navigationMenuFile() {
  return seed(
    NAVIGATION_MENU_FILE,
    `import { router, usePathname } from 'expo-router';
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
`
  );
}

function drawerButtonFile(model) {
  return generated(
    DRAWER_BUTTON_FILE,
    `${HEADER(model.name)}import { useNavigation } from 'expo-router';
import { DrawerActions } from 'expo-router/react-navigation';
import { SymbolView } from 'expo-symbols';
import { Pressable, type ColorValue } from 'react-native';

/** The header button that opens the drawer (mobile.navigation: drawer), on the first screen of each module. */
export function DrawerButton({ tintColor }: { tintColor?: ColorValue }) {
  const navigation = useNavigation();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel="Menu"
      hitSlop={8}
      onPress={() => navigation.dispatch(DrawerActions.toggleDrawer())}>
      <SymbolView name={{ ios: 'line.3.horizontal', android: 'menu', web: 'menu' }} size={24} tintColor={tintColor} />
    </Pressable>
  );
}
`
  );
}

export function navigationFiles(model) {
  const used = kinds(model);
  const files = [];
  if (used.has('tabs') || used.has('drawer')) files.push(navigationFile(model));
  if (used.has('drawer')) files.push(navigationMenuFile(), drawerButtonFile(model));
  return files;
}
