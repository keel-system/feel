import type { ReactNode } from 'react';
import { cn } from '../../lib/cn';
import { emptyStateVariants, type EmptyStateVariants } from './empty-state.variants';

export interface EmptyStateProps extends EmptyStateVariants {
  message: ReactNode;
  action?: ReactNode;
  className?: string;
}

export function EmptyState({ size, message, action, className }: EmptyStateProps) {
  return (
    <div className={cn(emptyStateVariants({ size }), className)}>
      <p className="text-base-content/70">{message}</p>
      {action}
    </div>
  );
}
