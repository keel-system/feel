import { useEffect, useRef } from 'react';
import { messages } from '../../messages';
import { loadMoreVariants, type LoadMoreVariants } from './load-more.variants';

export interface LoadMoreProps extends LoadMoreVariants {
  hasNext: boolean;
  loading: boolean;
  onMore: () => void;
}

/** The end of an endless collection: asks for the next page when it scrolls into view, or when pressed. */
export function LoadMore({ hasNext, loading, onMore, appearance, size }: LoadMoreProps) {
  const button = useRef<HTMLButtonElement>(null);
  const latest = useRef(onMore);
  useEffect(() => {
    latest.current = onMore;
  });
  useEffect(() => {
    const node = button.current;
    if (!node || !hasNext || loading || typeof IntersectionObserver === 'undefined') return;
    const observer = new IntersectionObserver((entries) => {
      if (entries.some((entry) => entry.isIntersecting)) latest.current();
    });
    observer.observe(node);
    return () => observer.disconnect();
  }, [hasNext, loading]);
  if (!hasNext) return null;
  return (
    <div className="flex justify-center">
      <button ref={button} type="button" className={loadMoreVariants({ appearance, size })} disabled={loading} onClick={onMore}>
        {loading ? <span className="loading loading-spinner loading-xs" aria-hidden="true" /> : null}
        {messages.loadMore}
      </button>
    </div>
  );
}
