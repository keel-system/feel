import type { ReactNode } from 'react';
import { Text, View } from 'react-native';
import { fieldValue, textOf } from '../../lib/record';
import { messages } from '../../messages';
import type { ItemSlots } from '../../sections/section-types';
import { Badge } from '../badge/badge';
import { Card } from '../card/card';
import { EmptyState } from '../empty-state/empty-state';
import { cardGridItemVariants, cardGridVariants, type CardGridVariants } from './card-grid.variants';

export interface CardGridProps<Row extends object> extends CardGridVariants {
  item: ItemSlots;
  rows: readonly Row[];
  rowKey: (row: Row) => string;
  rowActions?: (row: Row) => ReactNode;
  /** Where a card leads (rowLink): wraps its title, e.g. <Link href={…} asChild><Pressable>{content}</Pressable></Link>. */
  rowLink?: (row: Row, content: ReactNode) => ReactNode;
  empty?: ReactNode;
}

export function CardGrid<Row extends object>({ item, rows, rowKey, rowActions, rowLink, empty, columns }: CardGridProps<Row>) {
  if (rows.length === 0) return <EmptyState message={empty ?? messages.empty} />;
  return (
    <View className={cardGridVariants({ columns })}>
      {rows.map((row) => {
        const title = item.title ? textOf(fieldValue(row, item.title)) : '';
        const image = item.image ? textOf(fieldValue(row, item.image)) : '';
        const meta = item.meta?.map((field) => textOf(fieldValue(row, field))).filter(Boolean) ?? [];
        return (
          <Card
            key={rowKey(row)}
            title={rowLink ? rowLink(row, <Text className="text-lg font-semibold text-base-content">{title}</Text>) : title}
            image={image ? { src: image, alt: title } : null}
            actions={rowActions ? rowActions(row) : null}
            className={cardGridItemVariants({ columns })}
          >
            {item.subtitle ? <Text className="text-base text-base-content/70">{textOf(fieldValue(row, item.subtitle))}</Text> : null}
            {meta.length ? <Text className="text-sm text-base-content/60">{meta.join(' · ')}</Text> : null}
            {item.badge ? <Badge>{textOf(fieldValue(row, item.badge))}</Badge> : null}
          </Card>
        );
      })}
    </View>
  );
}
