import { useColorScheme } from 'react-native';
import { tokens } from './tokens';

type ColorKey = Extract<keyof (typeof tokens)['light'], `--color-${string}`>;
/** A color of the theme by its name: primary, base-content… (the keys of src/theme/tokens.ts without --color-). */
export type ColorName = ColorKey extends `--color-${infer Name}` ? Name : never;

/**
 * A color of the theme as a value, for the few props that take a color and not a class (ActivityIndicator,
 * placeholderTextColor, react-native-svg, navigator tints). Everything else uses classes (text-primary).
 */
export function useThemeColor(name: ColorName, alpha = 1): string {
  const scheme = useColorScheme() === 'dark' ? 'dark' : 'light';
  const channels = String((tokens[scheme] as Record<string, string | number>)[`--color-${name}`] ?? '0 0 0');
  const [r, g, b] = channels.split(' ');
  return alpha === 1 ? `rgb(${r}, ${g}, ${b})` : `rgba(${r}, ${g}, ${b}, ${alpha})`;
}
