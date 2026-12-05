import type { ReactNode } from 'react';
import { Text, View } from 'react-native';
import { cn } from '../../lib/cn';
import { messages } from '../../messages';
import { Button } from '../button/button';
import { bulkBarVariants, type BulkBarVariants } from './bulk-bar.variants';

export interface BulkBarProps extends BulkBarVariants {
  /** How many rows are selected: with none, the bar is not shown. */
  count: number;
  /** The bulkActions of the design. */
  children?: ReactNode;
  onClear?: () => void;
  className?: string;
}

export function BulkBar({ count, children, onClear, appearance, className }: BulkBarProps) {
  if (count === 0) return null;
  return (
    <View role="region" aria-label={messages.selected} className={cn(bulkBarVariants({ appearance }), className)}>
      <Text className="font-medium text-base-content">
        {count} {messages.selected}
      </Text>
      <View className="flex-row flex-wrap gap-2">{children}</View>
      {onClear ? (
        <Button size="sm" variant="ghost" onPress={onClear}>
          {messages.clearSelection}
        </Button>
      ) : null}
    </View>
  );
}
