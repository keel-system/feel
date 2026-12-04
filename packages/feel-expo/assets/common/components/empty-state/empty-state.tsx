import type { ReactNode } from 'react';
import { Text, View } from 'react-native';
import { cn } from '../../lib/cn';
import { emptyStateTextVariants, emptyStateVariants, type EmptyStateVariants } from './empty-state.variants';

export interface EmptyStateProps extends EmptyStateVariants {
  message: ReactNode;
  /** What to do about it (create the first one…). */
  action?: ReactNode;
  className?: string;
}

export function EmptyState({ size, message, action, className }: EmptyStateProps) {
  return (
    <View className={cn(emptyStateVariants({ size }), className)}>
      <Text className={emptyStateTextVariants({ size })}>{message}</Text>
      {action}
    </View>
  );
}
