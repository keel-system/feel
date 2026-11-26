import type { ReactNode } from 'react';
import { CardGrid, type CardGridProps } from '../components/card-grid/card-grid';
import { Pagination, type PaginationProps } from '../components/pagination/pagination';
import { SearchBox, type SearchBoxProps } from '../components/search-box/search-box';
import { Section, type SectionProps } from './section';

export interface CardsSectionProps<Row extends object> extends CardGridProps<Row>, Omit<SectionProps, 'children'> {
  /** Search box of the design (section search), above the collection: what is searched lives in the URL. */
  search?: SearchBoxProps | null;
  /** Filters of the design, above the collection (they live in the URL search params). */
  filters?: ReactNode;
  pagination?: PaginationProps | null;
}

export function CardsSection<Row extends object>({ title, description, actions, className, search, filters, pagination, ...collection }: CardsSectionProps<Row>) {
  return (
    <Section title={title} description={description} actions={actions} className={className}>
      {search || filters ? (
        <div className="flex flex-wrap items-end gap-3">
          {search ? <SearchBox {...search} /> : null}
          {filters}
        </div>
      ) : null}
      <CardGrid {...collection} />
      {pagination ? (
        <div className="flex justify-end">
          <Pagination {...pagination} />
        </div>
      ) : null}
    </Section>
  );
}
