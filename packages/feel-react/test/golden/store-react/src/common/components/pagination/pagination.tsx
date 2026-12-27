import { cn } from '../../lib/cn';
import { messages } from '../../messages';
import { paginationVariants, type PaginationVariants } from './pagination.variants';

export interface PaginationProps extends PaginationVariants {
  /** Current page, from 1. */
  page: number;
  /** Known total, when the operation returns it; otherwise hasNext decides. */
  pageCount?: number | null;
  hasNext?: boolean;
  /** Records in all the pages, when the operation returns it: what a "1-12 of 35" reads. */
  total?: number;
  /** Records per page: the range shown is (page - 1) * pageSize + 1 to min(page * pageSize, total). */
  pageSize?: number;
  onPageChange: (page: number) => void;
}

export function Pagination({ page, pageCount = null, hasNext, onPageChange, size }: PaginationProps) {
  const next = hasNext ?? (pageCount !== null && page < pageCount);
  const item = paginationVariants({ size });
  return (
    <nav className="join" aria-label={messages.pagination}>
      <button type="button" className={item} disabled={page <= 1} onClick={() => onPageChange(page - 1)}>
        {messages.previous}
      </button>
      <span className={cn(item, 'btn-disabled')} aria-current="page">
        {pageCount ? `${page} / ${pageCount}` : page}
      </span>
      <button type="button" className={item} disabled={!next} onClick={() => onPageChange(page + 1)}>
        {messages.next}
      </button>
    </nav>
  );
}
