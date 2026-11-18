import type { ReactNode } from 'react';
import { CardGrid, type CardGridProps } from '../components/card-grid/card-grid';
import { Pagination, type PaginationProps } from '../components/pagination/pagination';
import { Section, type SectionProps } from './section';

export interface CardsSectionProps<Row extends object> extends CardGridProps<Row>, Omit<SectionProps, 'children'> {
  /** Filters of the design, above the collection (they live in the URL search params). */
  filters?: ReactNode;
  pagination?: PaginationProps | null;
}

export function CardsSection<Row extends object>({ title, description, actions, className, filters, pagination, ...collection }: CardsSectionProps<Row>) {
  return (
    <Section title={title} description={description} actions={actions} className={className}>
      {filters ? <div className="flex flex-wrap items-end gap-3">{filters}</div> : null}
      <CardGrid {...collection} />
      {pagination ? (
        <div className="flex justify-end">
          <Pagination {...pagination} />
        </div>
      ) : null}
    </Section>
  );
}
