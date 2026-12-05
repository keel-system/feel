import { View } from 'react-native';
import { messages } from '../../messages';
import { Button } from '../button/button';
import { loadMoreVariants, type LoadMoreVariants } from './load-more.variants';

export interface LoadMoreProps extends LoadMoreVariants {
  hasNext: boolean;
  loading: boolean;
  onMore: () => void;
}

/**
 * The end of an endless collection: a button that asks for the next page. A screen that is only that
 * collection can also call onMore from the onEndReached of a FlashList.
 */
export function LoadMore({ hasNext, loading, onMore, size }: LoadMoreProps) {
  if (!hasNext) return null;
  return (
    <View className={loadMoreVariants({ size })}>
      <Button appearance="outline" size="sm" loading={loading} onPress={onMore}>
        {messages.loadMore}
      </Button>
    </View>
  );
}
