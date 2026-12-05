import type { ReactNode } from 'react';
import { Text, View } from 'react-native';
import { cn } from '../../lib/cn';
import { alertTextVariants, alertVariants, type AlertVariants } from './alert.variants';

export interface AlertProps extends AlertVariants {
  title?: ReactNode;
  children?: ReactNode;
  /** Buttons at its end (retry, close…). */
  actions?: ReactNode;
  className?: string;
}

/** An inline message, announced by screen readers when it appears (role alert). */
export function Alert({ tone, appearance, title, children, actions, className }: AlertProps) {
  const text = alertTextVariants({ tone, appearance });
  return (
    <View role="alert" className={cn(alertVariants({ tone, appearance }), className)}>
      <View className="flex-1 gap-1">
        {title ? <Text className={cn(text, 'font-semibold')}>{title}</Text> : null}
        {typeof children === 'string' || typeof children === 'number' ? <Text className={text}>{children}</Text> : children}
      </View>
      {actions ? <View className="flex-row gap-2">{actions}</View> : null}
    </View>
  );
}
