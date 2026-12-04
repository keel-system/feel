import { ActivityIndicator, View } from 'react-native';
import { useThemeColor } from '../../../theme/use-theme-color';
import { cn } from '../../lib/cn';
import { messages } from '../../messages';
import { loadingVariants, type LoadingVariants } from './loading.variants';

export interface LoadingProps extends LoadingVariants {
  className?: string;
}

export function Loading({ size, className }: LoadingProps) {
  const color = useThemeColor('primary');
  return (
    <View role="progressbar" aria-busy aria-label={messages.loading} className={cn(loadingVariants({ size }), className)}>
      <ActivityIndicator size={size === 'lg' ? 'large' : 'small'} color={color} />
    </View>
  );
}

/** Placeholder lines while a section loads (loading: skeleton). */
export function Skeleton({ lines = 3, className }: { lines?: number; className?: string }) {
  return (
    <View role="progressbar" aria-busy aria-label={messages.loading} className={cn('gap-3', className)}>
      {Array.from({ length: lines }, (_, index) => (
        <View key={index} className={cn('h-4 rounded-selector bg-base-300', index === lines - 1 ? 'w-2/3' : 'w-full')} />
      ))}
    </View>
  );
}
