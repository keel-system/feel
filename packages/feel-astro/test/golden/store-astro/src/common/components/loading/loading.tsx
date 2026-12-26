import { cn } from '../../lib/cn';
import { messages } from '../../messages';
import { loadingVariants, type LoadingVariants } from './loading.variants';

export interface LoadingProps extends LoadingVariants {
  className?: string;
}

export function Loading({ kind, size, className }: LoadingProps) {
  return (
    <div className={cn('flex justify-center p-6', className)} role="status" aria-live="polite">
      <span className={loadingVariants({ kind, size })} aria-hidden="true" />
      <span className="sr-only">{messages.loading}</span>
    </div>
  );
}

/** Placeholder lines while a section loads (loading: skeleton). */
export function Skeleton({ lines = 3, className }: { lines?: number; className?: string }) {
  return (
    <div className={cn('flex flex-col gap-3', className)} role="status" aria-live="polite">
      {Array.from({ length: lines }, (_, index) => (
        <div key={index} className="skeleton h-4 w-full" />
      ))}
      <span className="sr-only">{messages.loading}</span>
    </div>
  );
}
