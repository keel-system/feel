import { Image } from 'expo-image';
import type { ReactNode } from 'react';
import { Text, View } from 'react-native';
import { fieldValue, textOf } from '../../lib/record';
import { messages } from '../../messages';
import type { ItemSlots } from '../../sections/section-types';
import { Badge } from '../badge/badge';
import { EmptyState } from '../empty-state/empty-state';
import { itemListRowVariants, itemListVariants, type ItemListVariants } from './item-list.variants';

export interface ItemListProps<Row extends object> extends ItemListVariants {
  item: ItemSlots;
  rows: readonly Row[];
  rowKey: (row: Row) => string;
  rowActions?: (row: Row) => ReactNode;
  /** Where an item leads (rowLink): wraps its title, e.g. <Link href={…} asChild><Pressable>{content}</Pressable></Link>. */
  rowLink?: (row: Row, content: ReactNode) => ReactNode;
  empty?: ReactNode;
}

/**
 * Collection in rows. It draws every row: a screen whose only content is a long or endless list can move these
 * rows into a FlashList (@shopify/flash-list) as the screen's scroll view.
 */
export function ItemList<Row extends object>({ item, rows, rowKey, rowActions, rowLink, empty, appearance }: ItemListProps<Row>) {
  if (rows.length === 0) return <EmptyState message={empty ?? messages.empty} />;
  return (
    <View role="list" className={itemListVariants({ appearance })}>
      {rows.map((row) => {
        const image = item.image ? textOf(fieldValue(row, item.image)) : '';
        const title = <Text className="text-base font-medium text-base-content">{item.title ? textOf(fieldValue(row, item.title)) : ''}</Text>;
        const meta = item.meta?.map((field) => textOf(fieldValue(row, field))).filter(Boolean) ?? [];
        return (
          <View key={rowKey(row)} role="listitem" className={itemListRowVariants({ appearance })}>
            {image ? <Image source={{ uri: image }} contentFit="cover" className="size-12 rounded-box" /> : null}
            <View className="flex-1 gap-0.5">
              {rowLink ? rowLink(row, title) : title}
              {item.subtitle ? <Text className="text-sm text-base-content/70">{textOf(fieldValue(row, item.subtitle))}</Text> : null}
              {meta.length ? <Text className="text-xs text-base-content/60">{meta.join(' · ')}</Text> : null}
            </View>
            {item.badge ? <Badge>{textOf(fieldValue(row, item.badge))}</Badge> : null}
            {rowActions ? <View className="flex-row gap-2">{rowActions(row)}</View> : null}
          </View>
        );
      })}
    </View>
  );
}
