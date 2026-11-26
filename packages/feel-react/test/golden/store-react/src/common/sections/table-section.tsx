import type { ReactNode } from 'react';
import { BulkBar } from '../components/bulk-bar/bulk-bar';
import { ColumnToggle, type ColumnToggleProps } from '../components/column-toggle/column-toggle';
import { DataTable, type DataTableProps } from '../components/data-table/data-table';
import { LoadMore, type LoadMoreProps } from '../components/load-more/load-more';
import { Pagination, type PaginationProps } from '../components/pagination/pagination';
import { SearchBox, type SearchBoxProps } from '../components/search-box/search-box';
import { Section, type SectionProps } from './section';

export interface TableSectionProps<Row extends object> extends DataTableProps<Row>, Omit<SectionProps, 'children'> {
  /** Search box of the design (section search), above the collection: what is searched lives in the URL. */
  search?: SearchBoxProps | null;
  /** Filters of the design, above the collection (they live in the URL search params). */
  filters?: ReactNode;
  pagination?: PaginationProps | null;
  /** Endless collection (pagination: infinite): the end that loads the next page. */
  more?: LoadMoreProps | null;
  /** Buttons that act on the selected rows (bulkActions), in a bar shown while there is a selection. */
  bulkActions?: ReactNode;
  /** Menu of the columns that can be shown or hidden. */
  columnToggle?: ColumnToggleProps | null;
}

export function TableSection<Row extends object>({ title, description, actions, className, search, filters, pagination, more, bulkActions, columnToggle, ...collection }: TableSectionProps<Row>) {
  return (
    <Section title={title} description={description} actions={actions} className={className}>
      {search || filters || columnToggle ? (
        <div className="flex flex-wrap items-end gap-3">
          {search ? <SearchBox {...search} /> : null}
          {filters}
          {columnToggle ? (
            <div className="ms-auto">
              <ColumnToggle {...columnToggle} />
            </div>
          ) : null}
        </div>
      ) : null}
      {collection.selection && bulkActions ? (
        <BulkBar count={collection.selection.selected.length} onClear={() => collection.selection?.onChange([])}>
          {bulkActions}
        </BulkBar>
      ) : null}
      <DataTable {...collection} />
      {pagination ? (
        <div className="flex justify-end">
          <Pagination {...pagination} />
        </div>
      ) : null}
      {more ? <LoadMore {...more} /> : null}
    </Section>
  );
}
