import type { ReactNode } from 'react';
import { Text, View } from 'react-native';
import { cn } from '../../lib/cn';
import { badgeTextVariants, badgeVariants, type BadgeVariants } from './badge.variants';

export interface BadgeProps extends BadgeVariants {
  children?: ReactNode;
  className?: string;
}

export function Badge({ tone, appearance, size, className, children }: BadgeProps) {
  return (
    <View className={cn(badgeVariants({ tone, appearance, size }), className)}>
      <Text className={badgeTextVariants({ tone, appearance, size })}>{children}</Text>
    </View>
  );
}
