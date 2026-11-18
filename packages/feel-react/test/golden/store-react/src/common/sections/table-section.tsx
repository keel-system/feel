import type { ReactNode } from 'react';
import { DataTable, type DataTableProps } from '../components/data-table/data-table';
import { Pagination, type PaginationProps } from '../components/pagination/pagination';
import { Section, type SectionProps } from './section';

export interface TableSectionProps<Row extends object> extends DataTableProps<Row>, Omit<SectionProps, 'children'> {
  /** Filters of the design, above the collection (they live in the URL search params). */
  filters?: ReactNode;
  pagination?: PaginationProps | null;
}

export function TableSection<Row extends object>({ title, description, actions, className, filters, pagination, ...collection }: TableSectionProps<Row>) {
  return (
    <Section title={title} description={description} actions={actions} className={className}>
      {filters ? <div className="flex flex-wrap items-end gap-3">{filters}</div> : null}
      <DataTable {...collection} />
      {pagination ? (
        <div className="flex justify-end">
          <Pagination {...pagination} />
        </div>
      ) : null}
    </Section>
  );
}
