import type { ReactNode } from 'react';
import { cn } from '../../lib/cn';
import { metaTexts } from '../../lib/format';
import { fieldValue, textOf } from '../../lib/record';
import { messages } from '../../messages';
import type { ItemSlots } from '../../sections/section-types';
import { Badge } from '../badge/badge';
import { EmptyState } from '../empty-state/empty-state';
import { itemListVariants, type ItemListVariants } from './item-list.variants';

export interface ItemListProps<Row extends object> extends ItemListVariants {
  item: ItemSlots;
  rows: readonly Row[];
  rowKey: (row: Row) => string;
  rowActions?: (row: Row) => ReactNode;
  /** Where an item leads (rowLink): wraps its title in a link that stretches over the whole item. */
  rowLink?: (row: Row, content: ReactNode) => ReactNode;
  empty?: ReactNode;
}

export function ItemList<Row extends object>({ item, rows, rowKey, rowActions, rowLink, empty, appearance }: ItemListProps<Row>) {
  if (rows.length === 0) return <EmptyState message={empty ?? messages.empty} />;
  return (
    <ul className={cn(itemListVariants({ appearance }))}>
      {rows.map((row) => {
        const image = item.image ? textOf(fieldValue(row, item.image)) : '';
        const title = item.title ? textOf(fieldValue(row, item.title)) : '';
        const name = item.titleHidden ? <span className="sr-only">{title}</span> : title;
        return (
          <li key={rowKey(row)} className={cn('list-row items-center', rowLink && 'relative')}>
            {image ? <img className="size-10 rounded-box object-cover" src={image} alt="" /> : null}
            <div className="list-col-grow">
              <p className="font-medium">{rowLink ? rowLink(row, name) : name}</p>
              {item.subtitle ? <p className="text-sm text-base-content/70">{textOf(fieldValue(row, item.subtitle))}</p> : null}
              {item.meta?.length ? (
                <p className="text-xs text-base-content/60">{metaTexts(row, item.meta).join(' · ')}</p>
              ) : null}
            </div>
            {item.badge ? <Badge>{textOf(fieldValue(row, item.badge))}</Badge> : null}
            {rowActions ? <div className="relative z-10 flex gap-2">{rowActions(row)}</div> : null}
          </li>
        );
      })}
    </ul>
  );
}
