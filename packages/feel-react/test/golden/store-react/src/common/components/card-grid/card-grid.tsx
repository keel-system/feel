import type { ReactNode } from 'react';
import { cn } from '../../lib/cn';
import { fieldValue, textOf } from '../../lib/record';
import { messages } from '../../messages';
import type { ItemSlots } from '../../sections/section-types';
import { Badge } from '../badge/badge';
import { Card } from '../card/card';
import { EmptyState } from '../empty-state/empty-state';
import { cardGridVariants, type CardGridVariants } from './card-grid.variants';

export interface CardGridProps<Row extends object> extends CardGridVariants {
  item: ItemSlots;
  rows: readonly Row[];
  rowKey: (row: Row) => string;
  rowActions?: (row: Row) => ReactNode;
  empty?: ReactNode;
}

export function CardGrid<Row extends object>({ item, rows, rowKey, rowActions, empty, columns }: CardGridProps<Row>) {
  if (rows.length === 0) return <EmptyState message={empty ?? messages.empty} />;
  return (
    <div className={cn(cardGridVariants({ columns }))}>
      {rows.map((row) => {
        const title = item.title ? textOf(fieldValue(row, item.title)) : '';
        const image = item.image ? textOf(fieldValue(row, item.image)) : '';
        return (
          <Card key={rowKey(row)} title={title} image={image ? { src: image, alt: title } : null} actions={rowActions?.(row)}>
            {item.subtitle ? <p className="text-base-content/70">{textOf(fieldValue(row, item.subtitle))}</p> : null}
            {item.meta?.length ? (
              <p className="text-sm text-base-content/60">{item.meta.map((meta) => textOf(fieldValue(row, meta))).filter(Boolean).join(' · ')}</p>
            ) : null}
            {item.badge ? <Badge className="self-start">{textOf(fieldValue(row, item.badge))}</Badge> : null}
          </Card>
        );
      })}
    </div>
  );
}
