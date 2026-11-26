import type { ReactNode } from 'react';
import { ItemList, type ItemListProps } from '../components/item-list/item-list';
import { LoadMore, type LoadMoreProps } from '../components/load-more/load-more';
import { Pagination, type PaginationProps } from '../components/pagination/pagination';
import { SearchBox, type SearchBoxProps } from '../components/search-box/search-box';
import { Section, type SectionProps } from './section';

export interface ListSectionProps<Row extends object> extends ItemListProps<Row>, Omit<SectionProps, 'children'> {
  /** Search box of the design (section search), above the collection: what is searched lives in the URL. */
  search?: SearchBoxProps | null;
  /** Filters of the design, above the collection (they live in the URL search params). */
  filters?: ReactNode;
  pagination?: PaginationProps | null;
  /** Endless collection (pagination: infinite): the end that loads the next page. */
  more?: LoadMoreProps | null;
}

export function ListSection<Row extends object>({ title, description, actions, className, search, filters, pagination, more, ...collection }: ListSectionProps<Row>) {
  return (
    <Section title={title} description={description} actions={actions} className={className}>
      {search || filters ? (
        <div className="flex flex-wrap items-end gap-3">
          {search ? <SearchBox {...search} /> : null}
          {filters}
        </div>
      ) : null}
      <ItemList {...collection} />
      {pagination ? (
        <div className="flex justify-end">
          <Pagination {...pagination} />
        </div>
      ) : null}
      {more ? <LoadMore {...more} /> : null}
    </Section>
  );
}
