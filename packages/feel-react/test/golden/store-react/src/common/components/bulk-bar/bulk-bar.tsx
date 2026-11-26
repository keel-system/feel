import type { ReactNode } from 'react';
import { cn } from '../../lib/cn';
import { messages } from '../../messages';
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
    <div role="region" aria-label={messages.selected} className={cn(bulkBarVariants({ appearance }), className)}>
      <span className="font-medium">
        {count} {messages.selected}
      </span>
      <div className="flex flex-wrap gap-2">{children}</div>
      {onClear ? (
        <button type="button" className="btn btn-ghost btn-sm ms-auto" onClick={onClear}>
          {messages.clearSelection}
        </button>
      ) : null}
    </div>
  );
}
