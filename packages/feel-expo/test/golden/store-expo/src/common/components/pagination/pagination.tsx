import { Text, View } from 'react-native';
import { messages } from '../../messages';
import { Button } from '../button/button';
import { paginationVariants, type PaginationVariants } from './pagination.variants';

export interface PaginationProps extends PaginationVariants {
  /** Current page, from 1. */
  page: number;
  /** Known total, when the operation returns it; otherwise hasNext decides. */
  pageCount?: number | null;
  hasNext?: boolean;
  onPageChange: (page: number) => void;
}

export function Pagination({ page, pageCount = null, hasNext, onPageChange, size }: PaginationProps) {
  const next = hasNext ?? (pageCount !== null && page < pageCount);
  return (
    <View role="navigation" aria-label={messages.pagination} className={paginationVariants({ size })}>
      <Button size="sm" appearance="outline" disabled={page <= 1} onPress={() => onPageChange(page - 1)}>
        {messages.previous}
      </Button>
      <Text className="text-sm text-base-content/70">{pageCount ? `${page} / ${pageCount}` : page}</Text>
      <Button size="sm" appearance="outline" disabled={!next} onPress={() => onPageChange(page + 1)}>
        {messages.next}
      </Button>
    </View>
  );
}
