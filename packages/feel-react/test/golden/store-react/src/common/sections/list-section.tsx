import type { ReactNode } from 'react';
import { ItemList, type ItemListProps } from '../components/item-list/item-list';
import { Pagination, type PaginationProps } from '../components/pagination/pagination';
import { Section, type SectionProps } from './section';

export interface ListSectionProps<Row extends object> extends ItemListProps<Row>, Omit<SectionProps, 'children'> {
  /** Filters of the design, above the collection (they live in the URL search params). */
  filters?: ReactNode;
  pagination?: PaginationProps | null;
}

export function ListSection<Row extends object>({ title, description, actions, className, filters, pagination, ...collection }: ListSectionProps<Row>) {
  return (
    <Section title={title} description={description} actions={actions} className={className}>
      {filters ? <div className="flex flex-wrap items-end gap-3">{filters}</div> : null}
      <ItemList {...collection} />
      {pagination ? (
        <div className="flex justify-end">
          <Pagination {...pagination} />
        </div>
      ) : null}
    </Section>
  );
}
