import type { ReactNode } from 'react';
import { cn } from '../../lib/cn';
import { fieldValue } from '../../lib/record';
import { messages } from '../../messages';
import type { ColumnConfig, SortState } from '../../sections/section-types';
import { EmptyState } from '../empty-state/empty-state';
import { FormattedValue } from '../formatted-value/formatted-value';
import { dataTableVariants, type DataTableVariants } from './data-table.variants';

export interface DataTableProps<Row extends object> extends DataTableVariants {
  columns: readonly ColumnConfig[];
  rows: readonly Row[];
  rowKey: (row: Row) => string;
  /** Buttons of each row (rowActions). */
  rowActions?: (row: Row) => ReactNode;
  sort?: SortState | null;
  onSortChange?: (sort: SortState) => void;
  empty?: ReactNode;
  caption?: ReactNode;
}

const ALIGN = { start: 'text-start', center: 'text-center', end: 'text-end' } as const;

export function DataTable<Row extends object>({ columns, rows, rowKey, rowActions, sort, onSortChange, empty, caption, size, zebra }: DataTableProps<Row>) {
  if (rows.length === 0) return <EmptyState message={empty ?? messages.empty} />;
  const toggle = (field: string) =>
    onSortChange?.({ field, direction: sort?.field === field && sort.direction === 'asc' ? 'desc' : 'asc' });
  return (
    <div className="overflow-x-auto">
      <table className={cn(dataTableVariants({ size, zebra }))}>
        {caption ? <caption className="sr-only">{caption}</caption> : null}
        <thead>
          <tr>
            {columns.map((column) => (
              <th
                key={column.field}
                scope="col"
                className={ALIGN[column.align ?? 'start']}
                aria-sort={sort?.field === column.field ? (sort.direction === 'asc' ? 'ascending' : 'descending') : undefined}
              >
                {column.sortable && onSortChange ? (
                  <button type="button" className="btn btn-ghost btn-xs" onClick={() => toggle(column.field)}>
                    {column.label}
                  </button>
                ) : (
                  column.label
                )}
              </th>
            ))}
            {rowActions ? (
              <th scope="col">
                <span className="sr-only">{messages.actions}</span>
              </th>
            ) : null}
          </tr>
        </thead>
        <tbody>
          {rows.map((row) => (
            <tr key={rowKey(row)}>
              {columns.map((column) => (
                <td key={column.field} className={ALIGN[column.align ?? 'start']}>
                  <FormattedValue value={fieldValue(row, column.field)} format={column.format} />
                </td>
              ))}
              {rowActions ? (
                <td>
                  <div className="flex justify-end gap-2">{rowActions(row)}</div>
                </td>
              ) : null}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
