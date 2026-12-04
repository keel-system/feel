import type { ReactNode } from 'react';
import { View } from 'react-native';
import { CardGrid, type CardGridProps } from '../components/card-grid/card-grid';
import { LoadMore, type LoadMoreProps } from '../components/load-more/load-more';
import { Pagination, type PaginationProps } from '../components/pagination/pagination';
import { SearchBox, type SearchBoxProps } from '../components/search-box/search-box';
import { Section, type SectionProps } from './section';

export interface CardsSectionProps<Row extends object> extends CardGridProps<Row>, Omit<SectionProps, 'children'> {
  /** Search box of the design (section search), above the collection: what is searched lives in the route params. */
  search?: SearchBoxProps | null;
  /** Filters of the design, above the collection (they live in the route params). */
  filters?: ReactNode;
  pagination?: PaginationProps | null;
  /** Endless collection (pagination: infinite): the end that loads the next page. */
  more?: LoadMoreProps | null;
}

export function CardsSection<Row extends object>({ title, description, actions, className, search, filters, pagination, more, ...collection }: CardsSectionProps<Row>) {
  return (
    <Section title={title} description={description} actions={actions} className={className}>
      {search || filters ? (
        <View className="gap-3">
          {search ? <SearchBox {...search} /> : null}
          {filters}
        </View>
      ) : null}
      <CardGrid {...collection} />
      {pagination ? <Pagination {...pagination} /> : null}
      {more ? <LoadMore {...more} /> : null}
    </Section>
  );
}
